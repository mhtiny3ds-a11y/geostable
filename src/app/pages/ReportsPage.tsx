// Thư viện tạo Word chỉ tải khi cần
import { useEffect, useMemo, useState } from 'react';
import { PageHead } from '@/app/components/PageHead';
import { Empty, Field, LevelBadge } from '@/app/components/ui';
import { renderChartPng } from '@/app/lib/chartImage';
import { downloadBlob } from '@/app/lib/files';
import type { PageProps } from '@/app/routes';
import { deleteReportFiles, loadReportCharts, loadReportFile, saveReportCharts, saveReportFile } from '@/app/store';
import { reportCharts } from '@/core/charts';
import { buildReportData, type ChartImage, nextReportNumber, type ReportData, reportSummaries, reportTitle } from '@/core/report';
import {
  LEVEL_LABEL,
  type Project,
  QUANTITY_OF,
  QUANTITY_UNIT,
  REPORT_STATUS_LABEL,
  type ReportKind,
  type ReportRecord,
  TYPE_LABEL,
} from '@/core/types';
import { addDays, fmtDate, fmtDateTime, nowLocal, safeFileName, todayLocal, uid } from '@/core/util';

// Thư viện tạo file Word nặng nên chỉ tải khi cần
const buildDocx: typeof import('@/core/docx').buildDocx = async (...args) => (await import('@/core/docx')).buildDocx(...args);

interface RenderedChart extends ChartImage {
  dataUrl: string;
}

function renderCharts(project: Project, date: string): RenderedChart[] {
  const sums = reportSummaries(project, date);
  return reportCharts(project, sums).map((c) => {
    const width = 1000;
    const { dataUrl, bytes } = renderChartPng(c.option, width, c.height);
    return { title: c.title, png: bytes, width, height: c.height, dataUrl };
  });
}

function fileName(project: Project, r: ReportRecord) {
  const safe = safeFileName(project.name);
  return `${r.kind === 'daily' ? 'BC_ngay' : 'BC_tuan'}_${r.date}_${safe}${r.status === 'published' ? '_' + r.number.replace(/\//g, '-') : '_nhap'}.docx`;
}

export function ReportsPage(props: PageProps) {
  const { project, updateProject, userName } = props;
  const [openId, setOpenId] = useState<string | null>(null);
  const lastDate =
    project.readings
      .filter((r) => !r.deleted)
      .map((r) => r.time.slice(0, 10))
      .sort()
      .at(-1) ?? todayLocal();
  const [kind, setKind] = useState<ReportKind>('daily');
  const [date, setDate] = useState(lastDate);

  const open = project.reports.find((r) => r.id === openId);
  if (open) return <ReportEditor {...props} record={open} onBack={() => setOpenId(null)} />;

  const create = () => {
    const data = buildReportData(project, kind, date);
    const rec: ReportRecord = {
      id: uid(),
      number: '',
      kind,
      date,
      status: 'draft',
      createdAt: nowLocal(),
      createdBy: userName || undefined,
      comments: data.autoComments,
    };
    updateProject((p) => p.reports.push(rec), {
      action: 'Lập báo cáo nháp',
      detail: `${kind === 'daily' ? 'Ngày' : 'Tuần'} ${fmtDate(date)}`,
    });
    setOpenId(rec.id);
  };

  const list = [...project.reports].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="page">
      <PageHead title="Báo cáo" />
      <section className="card">
        <h3>Lập báo cáo mới</h3>
        <div className="form-row">
          <Field label="Loại">
            <div className="seg">
              <button className={kind === 'daily' ? 'on' : ''} onClick={() => setKind('daily')}>
                Báo cáo ngày
              </button>
              <button className={kind === 'weekly' ? 'on' : ''} onClick={() => setKind('weekly')}>
                Báo cáo tuần
              </button>
            </div>
          </Field>
          <Field label={kind === 'daily' ? 'Ngày báo cáo' : 'Ngày cuối tuần báo cáo'}>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <button className="btn primary" onClick={create} disabled={!project.readings.length}>
            Lập báo cáo
          </button>
        </div>
        <p className="muted small-text">
          {kind === 'weekly' ? `Kỳ báo cáo: ${fmtDate(addDays(date, -6))} – ${fmtDate(date)}. ` : ''}Số liệu tính đến hết ngày báo cáo. Báo
          cáo gồm bảng tổng hợp, điểm vượt ngưỡng, biểu đồ và nhận xét tự động để kỹ sư chỉnh sửa.
        </p>
      </section>
      <section className="card">
        <h3>Danh sách báo cáo</h3>
        {list.length === 0 ? (
          <p className="muted">Chưa có báo cáo.</p>
        ) : (
          <div className="table-wrap">
            <table className="grid">
              <thead>
                <tr>
                  <th>Số hiệu</th>
                  <th>Loại</th>
                  <th>Kỳ báo cáo</th>
                  <th>Trạng thái</th>
                  <th>Người lập</th>
                  <th>Người duyệt</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td>{r.number || <span className="muted">(nháp)</span>}</td>
                    <td>{r.kind === 'daily' ? 'Ngày' : 'Tuần'}</td>
                    <td>{r.kind === 'daily' ? fmtDate(r.date) : `${fmtDate(addDays(r.date, -6))} – ${fmtDate(r.date)}`}</td>
                    <td>
                      <span className={`tag status-${r.status}`}>{REPORT_STATUS_LABEL[r.status]}</span>
                    </td>
                    <td>{r.createdBy}</td>
                    <td>{r.approvedBy}</td>
                    <td className="row-actions">
                      <button className="btn small" onClick={() => setOpenId(r.id)}>
                        Mở
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ReportEditor({ project, updateProject, userName, record, onBack }: PageProps & { record: ReportRecord; onBack: () => void }) {
  const published = record.status === 'published';
  const liveData = useMemo(
    () => (published ? null : buildReportData(project, record.kind, record.date)),
    [published, project, record.kind, record.date],
  );
  const data = (published ? (record.snapshot as ReportData) : liveData)!;
  const [charts, setCharts] = useState<RenderedChart[] | null>(null);
  const [comments, setComments] = useState(record.comments);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (published) {
        const saved = await loadReportCharts(record.id);
        if (alive) setCharts(saved.map((c) => ({ ...c, png: new Uint8Array() })));
      } else {
        // Nhường luồng giao diện trước khi vẽ biểu đồ
        await new Promise((r) => setTimeout(r, 30));
        if (alive) setCharts(renderCharts(project, record.date));
      }
    })();
    return () => {
      alive = false;
    };
  }, [published, project, record.id, record.date]);

  const saveComments = () => {
    if (comments !== record.comments)
      updateProject((p) => {
        p.reports = p.reports.map((r) => (r.id === record.id ? { ...r, comments } : r));
      });
  };

  const downloadWord = async () => {
    setError(null);
    try {
      setBusy('Đang tạo file Word…');
      if (published) {
        const blob = await loadReportFile(record.id);
        if (!blob) throw new Error('Không tìm thấy file đã phát hành trên máy này.');
        downloadBlob(blob, fileName(project, record));
      } else {
        const blob = await buildDocx(project, { ...record, comments }, data, charts ?? renderCharts(project, record.date));
        downloadBlob(blob, fileName(project, { ...record, comments }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const approve = () => {
    saveComments();
    updateProject(
      (p) => {
        p.reports = p.reports.map((r) =>
          r.id === record.id ? { ...r, comments, status: 'approved', approvedBy: userName || r.approvedBy || undefined } : r,
        );
      },
      { action: 'Duyệt báo cáo', detail: fmtDate(record.date) },
    );
  };

  const publish = async () => {
    if (!confirm('Phát hành sẽ khóa số liệu và nội dung báo cáo. Tiếp tục?')) return;
    setError(null);
    try {
      setBusy('Đang phát hành…');
      const number = nextReportNumber(project, record.kind, record.date);
      const rendered = charts ?? renderCharts(project, record.date);
      const rec: ReportRecord = { ...record, comments, number, status: 'published', publishedAt: nowLocal(), snapshot: data };
      const blob = await buildDocx(project, rec, data, rendered);
      await saveReportFile(record.id, blob);
      await saveReportCharts(
        record.id,
        rendered.map(({ title, dataUrl, width, height }) => ({ title, dataUrl, width, height })),
      );
      updateProject(
        (p) => {
          p.reports = p.reports.map((r) => (r.id === record.id ? rec : r));
        },
        { action: 'Phát hành báo cáo', detail: number },
      );
      downloadBlob(blob, fileName(project, rec));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!confirm('Xóa báo cáo nháp này?')) return;
    await deleteReportFiles(record.id);
    updateProject(
      (p) => {
        p.reports = p.reports.filter((r) => r.id !== record.id);
      },
      { action: 'Xóa báo cáo nháp', detail: fmtDate(record.date) },
    );
    onBack();
  };

  if (!data) return <Empty title="Báo cáo không có dữ liệu" />;

  return (
    <div className="page">
      <div className="page-head no-print">
        <div>
          <button className="link-btn" onClick={onBack}>
            ← Danh sách báo cáo
          </button>
          <h1>
            {reportTitle(record.kind, data)} <span className={`tag status-${record.status}`}>{REPORT_STATUS_LABEL[record.status]}</span>
          </h1>
        </div>
        <div className="page-actions">
          {!published && (
            <button className="btn ghost danger" onClick={remove}>
              Xóa nháp
            </button>
          )}
          <button className="btn" onClick={() => window.print()}>
            In / Lưu PDF
          </button>
          <button className="btn" onClick={downloadWord} disabled={!!busy || !charts}>
            Tải Word (.docx)
          </button>
          {record.status === 'draft' && (
            <button className="btn primary" onClick={approve}>
              Duyệt
            </button>
          )}
          {record.status === 'approved' && (
            <button className="btn primary" onClick={publish} disabled={!!busy || !charts}>
              Phát hành
            </button>
          )}
        </div>
      </div>
      {(busy || error) && <p className={`note no-print ${error ? 'bad' : ''}`}>{error ?? busy}</p>}
      {!published && (
        <section className="card no-print">
          <Field label="Nhận xét và kiến nghị" hint="Gợi ý tự động theo số liệu — chỉnh sửa trước khi duyệt. Mỗi dòng là một đoạn.">
            <textarea rows={8} value={comments} onChange={(e) => setComments(e.target.value)} onBlur={saveComments} />
          </Field>
          <div className="actions">
            <button className="btn ghost" onClick={() => setComments(data.autoComments)}>
              Khôi phục gợi ý tự động
            </button>
          </div>
        </section>
      )}
      <ReportPaper project={project} record={{ ...record, comments }} data={data} charts={charts} />
    </div>
  );
}

function ReportPaper({
  project,
  record,
  data,
  charts,
}: {
  project: Project;
  record: ReportRecord;
  data: ReportData;
  charts: RenderedChart[] | null;
}) {
  const exceeded = data.rows.filter((r) => r.level > 0).sort((a, b) => b.level - a.level);
  return (
    <article className="paper">
      <div className="paper-top">
        <div>
          <b>{project.monitoringContractor || 'ĐƠN VỊ QUAN TRẮC'}</b>
          <div>Số: {record.number || '(nháp)'}</div>
        </div>
        <div className="muted">{record.publishedAt ? `Phát hành ${fmtDateTime(record.publishedAt)}` : ''}</div>
      </div>
      <h2 className="paper-title">{reportTitle(data.kind, data)}</h2>
      <p className="paper-sub">Công trình: {project.name}</p>

      <h3>1. Thông tin chung</h3>
      <table className="paper-table info">
        <tbody>
          {[
            ['Chủ đầu tư', project.owner],
            ['Nhà thầu thi công', project.contractor],
            ['Tư vấn giám sát', project.supervisor],
            ['Đơn vị quan trắc', project.monitoringContractor],
            ['Địa điểm', project.location],
            ['Giai đoạn thi công', data.stage],
            ['Kỳ báo cáo', data.kind === 'daily' ? fmtDate(data.date) : `${fmtDate(data.from)} – ${fmtDate(data.to)}`],
          ].map(([k, v]) => (
            <tr key={k}>
              <th>{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>2. Tổng hợp tình trạng</h3>
      <p>
        Tổng số điểm có số liệu: {data.rows.length}. Bình thường: {data.counts[0]} · Chú ý: {data.counts[1]} · Cảnh báo: {data.counts[2]} ·
        Báo động: {data.counts[3]}.
      </p>
      {exceeded.length ? (
        <table className="paper-table">
          <thead>
            <tr>
              <th>Mã điểm</th>
              <th>Loại</th>
              <th>Giá trị</th>
              <th>Tốc độ /ngày</th>
              <th>Cho phép</th>
              <th>Mức</th>
            </tr>
          </thead>
          <tbody>
            {exceeded.map((r) => (
              <tr key={r.code}>
                <td>{r.code}</td>
                <td>{TYPE_LABEL[r.type].split(' (')[0]}</td>
                <td>
                  {r.value} {QUANTITY_UNIT[QUANTITY_OF[r.type]]} {r.extra}
                </td>
                <td>{r.rate}</td>
                <td>{r.allowed}</td>
                <td className={`lvl-cell${r.level}`}>{LEVEL_LABEL[r.level]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>
          <i>Không có điểm vượt ngưỡng Chú ý.</i>
        </p>
      )}

      <h3>3. Kết quả quan trắc</h3>
      {(['INC', 'PZ', 'SM'] as const).map((type, idx) => {
        const rows = data.rows.filter((r) => r.type === type);
        if (!rows.length) return null;
        const unit = QUANTITY_UNIT[QUANTITY_OF[type]];
        return (
          <div key={type}>
            <h4>
              3.{idx + 1}. {TYPE_LABEL[type]}
            </h4>
            <table className="paper-table">
              <thead>
                <tr>
                  <th>Mã điểm</th>
                  <th>Lần đo</th>
                  <th>{type === 'INC' ? `Chuyển vị max (${unit})` : type === 'PZ' ? `Thay đổi MN (${unit})` : `Độ lún (${unit})`}</th>
                  <th>{type === 'INC' ? 'Độ sâu' : type === 'PZ' ? 'Cao độ MN' : 'Nhóm'}</th>
                  <th>Δ lần trước</th>
                  <th>Tốc độ /ngày</th>
                  {data.kind === 'weekly' && (
                    <>
                      <th>Max tuần</th>
                      <th>Δ tuần</th>
                    </>
                  )}
                  <th>Cho phép</th>
                  <th>Mức</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.code}>
                    <td>{r.code}</td>
                    <td>{r.time}</td>
                    <td>{r.value}</td>
                    <td>{r.extra || r.group}</td>
                    <td>{r.delta}</td>
                    <td>{r.rate}</td>
                    {data.kind === 'weekly' && (
                      <>
                        <td>{r.week?.max ?? '—'}</td>
                        <td>{r.week?.change ?? '—'}</td>
                      </>
                    )}
                    <td>{r.allowed}</td>
                    <td className={`lvl-cell${r.level}`}>
                      <LevelBadge level={r.level} small />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      <h3>4. Biểu đồ</h3>
      {!charts && <p className="muted">Đang vẽ biểu đồ…</p>}
      {charts?.length === 0 && <p className="muted">Không có biểu đồ.</p>}
      <div className="paper-charts">
        {charts?.map((c, i) => (
          <figure key={i}>
            <img src={c.dataUrl} alt={c.title} />
            <figcaption>
              Hình {i + 1}. {c.title}
            </figcaption>
          </figure>
        ))}
      </div>

      <h3>5. Nhận xét và kiến nghị</h3>
      {record.comments
        .split('\n')
        .filter((l) => l.trim())
        .map((l, i) => (
          <p key={i}>{l.replace(/^- /, '• ')}</p>
        ))}

      <div className="signatures">
        <div>
          <b>NGƯỜI LẬP</b>
          <span>{record.createdBy}</span>
        </div>
        <div>
          <b>CHỦ TRÌ QUAN TRẮC</b>
          <span>{record.approvedBy}</span>
        </div>
      </div>
    </article>
  );
}
