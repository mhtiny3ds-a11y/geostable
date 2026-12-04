// Xuất báo cáo Word (.docx) — tách riêng để chỉ tải khi cần
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { reportTitle, type ChartImage, type ReportData } from './report';
import type { Project, ReportRecord } from './types';
import { LEVEL_LABEL, QUANTITY_OF, QUANTITY_UNIT, TYPE_LABEL } from './types';
import { fmtDate } from './util';

const LEVEL_FILL = ['E3F4E9', 'FFF4CC', 'FDE3D0', 'F9D6D6'];
const FONT = 'Times New Roman';

const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: '808080' };
const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

function cell(
  text: string,
  o: { bold?: boolean; fill?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; width?: number } = {},
) {
  return new TableCell({
    borders,
    width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
    shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: o.align ?? AlignmentType.CENTER,
        children: [new TextRun({ text, bold: o.bold, size: 20, font: FONT })],
      }),
    ],
  });
}

function table(header: string[], rows: string[][], fills?: (string | undefined)[]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: header.map((h) => cell(h, { bold: true, fill: 'E7ECF3' })) }),
      ...rows.map(
        (r, i) =>
          new TableRow({
            children: r.map((c, j) =>
              cell(c, { fill: j === r.length - 1 ? fills?.[i] : undefined, align: j === 0 ? AlignmentType.LEFT : AlignmentType.CENTER }),
            ),
          }),
      ),
    ],
  });
}

const p = (
  text: string,
  o: {
    bold?: boolean;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    italics?: boolean;
    spacingAfter?: number;
  } = {},
) =>
  new Paragraph({
    alignment: o.align,
    spacing: { after: o.spacingAfter ?? 100 },
    children: [new TextRun({ text, bold: o.bold, size: o.size ?? 24, italics: o.italics, font: FONT })],
  });

const h = (text: string) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
    children: [new TextRun({ text, bold: true, size: 26, font: FONT, color: '000000' })],
  });

export async function buildDocx(project: Project, record: ReportRecord, data: ReportData, charts: ChartImage[]): Promise<Blob> {
  const children: (Paragraph | Table)[] = [];
  children.push(p(project.monitoringContractor || 'ĐƠN VỊ QUAN TRẮC', { bold: true, size: 22 }));
  children.push(p(`Số: ${record.number || '(nháp)'}`, { size: 22, spacingAfter: 240 }));
  children.push(p(reportTitle(data.kind, data), { bold: true, size: 32, align: AlignmentType.CENTER, spacingAfter: 60 }));
  children.push(p(`Công trình: ${project.name}`, { bold: true, align: AlignmentType.CENTER, spacingAfter: 240 }));

  children.push(h('1. Thông tin chung'));
  const info: [string, string][] = [
    ['Công trình', project.name],
    ['Chủ đầu tư', project.owner ?? ''],
    ['Nhà thầu thi công', project.contractor ?? ''],
    ['Tư vấn giám sát', project.supervisor ?? ''],
    ['Đơn vị quan trắc', project.monitoringContractor ?? ''],
    ['Địa điểm', project.location ?? ''],
    ['Giai đoạn thi công', data.stage ?? ''],
    ['Kỳ báo cáo', data.kind === 'daily' ? fmtDate(data.date) : `${fmtDate(data.from)} – ${fmtDate(data.to)}`],
  ];
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: info.map(
        ([k, v]) =>
          new TableRow({
            children: [
              cell(k, { bold: true, align: AlignmentType.LEFT, width: 30, fill: 'F3F5F8' }),
              cell(v, { align: AlignmentType.LEFT, width: 70 }),
            ],
          }),
      ),
    }),
  );

  children.push(h('2. Tổng hợp tình trạng'));
  const c = data.counts;
  children.push(
    p(`Tổng số điểm có số liệu: ${data.rows.length}. Bình thường: ${c[0]} · Chú ý: ${c[1]} · Cảnh báo: ${c[2]} · Báo động: ${c[3]}.`),
  );
  const exceeded = data.rows.filter((r) => r.level > 0).sort((a, b) => b.level - a.level);
  if (exceeded.length) {
    children.push(p('Các điểm vượt ngưỡng:', { bold: true }));
    children.push(
      table(
        ['Mã điểm', 'Loại', 'Giá trị', 'Tốc độ /ngày', 'Cho phép', 'Mức'],
        exceeded.map((r) => [
          r.code,
          TYPE_LABEL[r.type].split(' (')[0],
          `${r.value} ${QUANTITY_UNIT[QUANTITY_OF[r.type]]} ${r.extra}`.trim(),
          r.rate,
          r.allowed,
          LEVEL_LABEL[r.level],
        ]),
        exceeded.map((r) => LEVEL_FILL[r.level]),
      ),
    );
  } else children.push(p('Không có điểm vượt ngưỡng Chú ý.', { italics: true }));

  children.push(h('3. Kết quả quan trắc'));
  let sec = 1;
  for (const type of ['INC', 'PZ', 'SM'] as const) {
    const rows = data.rows.filter((r) => r.type === type);
    if (!rows.length) continue;
    const unit = QUANTITY_UNIT[QUANTITY_OF[type]];
    children.push(p(`3.${sec++}. ${TYPE_LABEL[type]}`, { bold: true }));
    const valueHead = type === 'INC' ? `Chuyển vị max (${unit})` : type === 'PZ' ? `Thay đổi MN (${unit})` : `Độ lún (${unit})`;
    const header = [
      'Mã điểm',
      'Lần đo',
      valueHead,
      type === 'SM' ? 'Ghi chú' : type === 'INC' ? 'Độ sâu' : 'Cao độ MN',
      `Δ lần trước (${unit})`,
      `Tốc độ (${unit}/ng)`,
    ];
    if (data.kind === 'weekly') header.push(`Max tuần`, `Δ tuần`);
    header.push('Cho phép', 'Mức');
    children.push(
      table(
        header,
        rows.map((r) => {
          const out = [r.code, r.time, r.value, r.extra || r.group, r.delta, r.rate];
          if (data.kind === 'weekly') out.push(r.week?.max ?? '—', r.week?.change ?? '—');
          out.push(r.allowed, LEVEL_LABEL[r.level]);
          return out;
        }),
        rows.map((r) => LEVEL_FILL[r.level]),
      ),
    );
  }

  children.push(h('4. Biểu đồ'));
  charts.forEach((ch, i) => {
    const w = 600;
    const hh = Math.round((ch.height / ch.width) * w);
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new ImageRun({ type: 'png', data: ch.png, transformation: { width: w, height: hh } })],
      }),
    );
    children.push(p(`Hình ${i + 1}. ${ch.title}`, { italics: true, align: AlignmentType.CENTER, size: 20, spacingAfter: 200 }));
  });

  children.push(h('5. Nhận xét và kiến nghị'));
  for (const line of (record.comments || data.autoComments).split('\n').filter((l) => l.trim())) {
    children.push(p(line.replace(/^- /, '• ')));
  }

  children.push(p('', { spacingAfter: 300 }));
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              children: [
                p('NGƯỜI LẬP', { bold: true, align: AlignmentType.CENTER }),
                p('', { spacingAfter: 900 }),
                p(record.createdBy ?? '', { align: AlignmentType.CENTER }),
              ],
            }),
            new TableCell({
              children: [
                p('CHỦ TRÌ QUAN TRẮC', { bold: true, align: AlignmentType.CENTER }),
                p('', { spacingAfter: 900 }),
                p(record.approvedBy ?? '', { align: AlignmentType.CENTER }),
              ],
            }),
          ],
        }),
      ],
    }),
  );

  const doc = new Document({
    creator: 'GeoStable',
    title: reportTitle(data.kind, data),
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [
      {
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 } } },
        children,
      },
    ],
  });
  return Packer.toBlob(doc);
}
