// Nhận xét tự động gợi ý cho báo cáo — kỹ sư sửa trước khi phát hành
import type { InstrumentSummary } from './calc';
import { LEVEL_LABEL, QUANTITY_OF, QUANTITY_UNIT } from './types';
import { fmtNum } from './util';

export function describe(s: InstrumentSummary): string | null {
  const { inst, latest } = s;
  if (!latest) return null;
  const q = QUANTITY_OF[inst.type];
  const unit = QUANTITY_UNIT[q];
  const digits = q === 'level' ? 2 : 1;
  const lvl = LEVEL_LABEL[s.assessment.level];
  const delta = s.delta === null ? '' : `, thay đổi ${fmtNum(s.delta, digits, true)} ${unit} so với lần đo trước`;
  const rate = s.rate === null ? '' : ` (tốc độ ${fmtNum(s.rate, digits + 1)} ${unit}/ngày)`;
  if (inst.type === 'INC')
    return `${inst.code}: chuyển vị ngang lớn nhất ${fmtNum(latest.metric)} mm tại độ sâu ${fmtNum(latest.maxDepth, 1)} m (trục A ${fmtNum(latest.maxA, 1, true)} mm, trục B ${fmtNum(latest.maxB, 1, true)} mm)${delta}${rate}, ở mức ${lvl}.`;
  if (inst.type === 'PZ')
    return `${inst.code}: mực nước ${fmtNum(latest.level, 2)} m, thay đổi ${fmtNum(latest.metric, 2, true)} m so với ban đầu${delta}${rate}, ở mức ${lvl}.`;
  return `${inst.code}: độ lún tích lũy ${fmtNum(latest.metric)} mm${delta}${rate}, ở mức ${lvl}.`;
}

export function autoComments(summaries: InstrumentSummary[]): string {
  const measured = summaries.filter((s) => s.latest);
  if (measured.length === 0) return 'Chưa có số liệu đo trong kỳ báo cáo.';
  const lines: string[] = [];
  const worst = [...measured].sort((a, b) => b.assessment.level - a.assessment.level);
  const exceeded = worst.filter((s) => s.assessment.level >= 1);
  if (exceeded.length === 0) {
    lines.push(`Tất cả ${measured.length} điểm đo đều ở mức Bình thường, dưới ngưỡng Chú ý.`);
  } else {
    const n3 = exceeded.filter((s) => s.assessment.level === 3).length;
    const n2 = exceeded.filter((s) => s.assessment.level === 2).length;
    const n1 = exceeded.filter((s) => s.assessment.level === 1).length;
    const parts = [n3 && `${n3} điểm Báo động`, n2 && `${n2} điểm Cảnh báo`, n1 && `${n1} điểm Chú ý`].filter(Boolean);
    lines.push(`Có ${parts.join(', ')} trên tổng số ${measured.length} điểm đo.`);
    for (const s of exceeded) {
      const d = describe(s);
      if (d) lines.push('- ' + d);
    }
  }
  // Điểm lớn nhất theo từng loại
  for (const type of ['INC', 'PZ', 'SM'] as const) {
    const ofType = measured.filter((s) => s.inst.type === type && s.assessment.level === 0);
    if (ofType.length === 0) continue;
    const top = ofType.reduce((a, b) => (Math.abs(b.latest!.metric) > Math.abs(a.latest!.metric) ? b : a));
    const d = describe(top);
    if (d) lines.push('- ' + d);
  }
  const worstLevel = Math.max(0, ...exceeded.map((s) => s.assessment.level));
  if (worstLevel === 3) {
    lines.push(
      'Kiến nghị: thông báo ngay cho chủ đầu tư, tư vấn giám sát và nhà thầu thi công; xem xét tạm dừng thi công tại khu vực có điểm Báo động, đo kiểm tra lại và tăng tần suất quan trắc cho đến khi có biện pháp xử lý được chấp thuận.',
    );
  } else if (worstLevel === 2) {
    lines.push(
      'Kiến nghị: tăng tần suất quan trắc tại các điểm Cảnh báo, thông báo tư vấn giám sát và nhà thầu thi công để rà soát biện pháp thi công và chuẩn bị phương án xử lý.',
    );
  } else if (worstLevel === 1) {
    lines.push('Kiến nghị: tiếp tục quan trắc theo tần suất đã duyệt, theo dõi sát xu hướng tại các điểm Chú ý.');
  } else {
    lines.push('Kiến nghị: tiếp tục quan trắc theo tần suất đã duyệt.');
  }
  return lines.join('\n');
}
