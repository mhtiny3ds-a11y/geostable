import { useMemo, useState } from 'react';
import { describe } from '../../core/comments';
import { summarizeAll, type InstrumentSummary } from '../../core/calc';
import { LEVEL_COLOR } from '../../core/charts';
import type { Level } from '../../core/types';
import { LEVEL_LABEL, QUANTITY_OF, QUANTITY_UNIT, TYPE_SHORT } from '../../core/types';
import { fmtDate, fmtDateTime, fmtNum, nowLocal, uid } from '../../core/util';
import type { PageProps } from '../App';
import { Empty, Field, LevelBadge, Modal } from './ui';

export function Dashboard({ project, updateProject, go, userName }: PageProps) {
  const sums = useMemo(() => summarizeAll(project), [project]);
  const [ackFor, setAckFor] = useState<InstrumentSummary | null>(null);
  const [filter, setFilter] = useState<'all' | 'INC' | 'PZ' | 'SM'>('all');

  const counts = [0, 0, 0, 0];
  let noData = 0;
  for (const s of sums) s.latest ? counts[s.assessment.level]++ : noData++;
  const exceeded = sums.filter((s) => s.latest && s.assessment.level > 0).sort((a, b) => b.assessment.level - a.assessment.level);
  const lastTime = sums.map((s) => s.latest?.time).filter(Boolean).sort().at(-1);
  const today = nowLocal().slice(0, 10);
  const stage = [...project.stages].filter((s) => s.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0];
  const isAcked = (s: InstrumentSummary) => project.acks.some((a) => a.readingId === s.latest?.readingId && a.level >= s.assessment.level);

  const sorted = [...sums]
    .filter((s) => filter === 'all' || s.inst.type === filter)
    .sort((a, b) => b.assessment.level - a.assessment.level || a.inst.code.localeCompare(b.inst.code, 'vi', { numeric: true }));

  if (project.instruments.length === 0)
    return (
      <div className="page">
        <PageHead title="Tổng quan" />
        <Empty title="Dự án chưa có điểm đo">
          <p>Bắt đầu bằng việc khai báo điểm đo (inclinometer, piezometer, mốc lún) và ngưỡng cảnh báo.</p>
          <button className="btn primary" onClick={() => go('instruments')}>
            Khai báo điểm đo
          </button>
        </Empty>
      </div>
    );

  const mail = () => {
    const subject = `[Quan trắc] ${exceeded.length ? 'CẢNH BÁO' : 'Tình trạng'} – ${project.name} – ${fmtDate(today)}`;
    const lines = [
      `Công trình: ${project.name}`,
      `Số liệu đến: ${fmtDateTime(lastTime)}`,
      '',
      exceeded.length ? `Có ${exceeded.length} điểm vượt ngưỡng:` : 'Không có điểm vượt ngưỡng.',
      ...exceeded.map((s) => `- [${LEVEL_LABEL[s.assessment.level]}] ${describe(s)}`),
      '',
      `Người gửi: ${userName || ''}`,
    ];
    location.href = `mailto:${encodeURIComponent(project.alertEmails)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  };

  return (
    <div className="page">
      <PageHead title="Tổng quan">
        <button className="btn" onClick={mail} title={project.alertEmails ? `Gửi tới: ${project.alertEmails}` : 'Chưa khai báo email nhận cảnh báo'}>
          Soạn email cảnh báo
        </button>
        <button className="btn primary" onClick={() => go('entry')}>
          Nhập số liệu
        </button>
      </PageHead>
      <p className="lead">
        Số liệu mới nhất: <b>{fmtDateTime(lastTime) || 'chưa có'}</b>
        {stage && (
          <>
            {' '}
            · Giai đoạn: <b>{stage.name}</b>
          </>
        )}
      </p>

      <div className="kpis">
        {([3, 2, 1, 0] as Level[]).map((l) => (
          <div key={l} className={`kpi lvl-border${l}`}>
            <span className="kpi-num">{counts[l]}</span>
            <span className="kpi-label">
              <span className="dot" style={{ background: LEVEL_COLOR[l] }} />
              {LEVEL_LABEL[l]}
            </span>
          </div>
        ))}
        <div className="kpi">
          <span className="kpi-num muted">{noData}</span>
          <span className="kpi-label">Chưa có số liệu</span>
        </div>
      </div>

      <div className={`dash-grid${project.planImage ? '' : ' single'}`}>
        {project.planImage && (
          <section className="card">
            <h3>Mặt bằng điểm đo</h3>
            <SitePlan image={project.planImage} sums={sums} />
          </section>
        )}
        <section className="card">
          <h3>Cần xử lý ({exceeded.length})</h3>
          {exceeded.length === 0 ? (
            <p className="muted">Tất cả điểm đo dưới ngưỡng Chú ý.</p>
          ) : (
            <ul className="alert-list">
              {exceeded.map((s) => {
                const acked = isAcked(s);
                return (
                  <li key={s.inst.id} className={`alert-item lvl-border${s.assessment.level}`}>
                    <div>
                      <LevelBadge level={s.assessment.level} small /> <b>{s.inst.code}</b>
                      <div className="alert-text">{describe(s)}</div>
                    </div>
                    {acked ? (
                      <span className="acked">Đã xác nhận</span>
                    ) : (
                      <button className="btn small" onClick={() => setAckFor(s)}>
                        Xác nhận
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h3>Tất cả điểm đo</h3>
          <div className="seg">
            {(['all', 'INC', 'PZ', 'SM'] as const).map((f) => (
              <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                {f === 'all' ? 'Tất cả' : TYPE_SHORT[f]}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Loại</th>
                <th>Nhóm / vị trí</th>
                <th>Lần đo gần nhất</th>
                <th className="num">Giá trị</th>
                <th className="num">Δ lần trước</th>
                <th className="num">Tốc độ /ngày</th>
                <th className="num">Cho phép</th>
                <th>Mức</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((s) => {
                const q = QUANTITY_OF[s.inst.type];
                const unit = QUANTITY_UNIT[q];
                const d = q === 'level' ? 2 : 1;
                return (
                  <tr key={s.inst.id} className={s.inst.status !== 'active' ? 'dim' : ''}>
                    <td>
                      <b>{s.inst.code}</b>
                    </td>
                    <td>{TYPE_SHORT[s.inst.type]}</td>
                    <td>{s.inst.group}</td>
                    <td>{s.latest ? fmtDateTime(s.latest.time) : <span className="muted">—</span>}</td>
                    <td className="num">
                      {s.latest ? (
                        <>
                          {fmtNum(s.latest.metric, d, q === 'level')} {unit}
                          {s.inst.type === 'INC' && <span className="muted"> @{fmtNum(s.latest.maxDepth, 1)} m</span>}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="num">{fmtNum(s.delta, d, true)}</td>
                    <td className="num">{fmtNum(s.rate, d + 1)}</td>
                    <td className="num">{s.threshold ? `${fmtNum(s.threshold.allowed, d)} ${unit}` : <span className="muted">chưa có</span>}</td>
                    <td>{s.latest ? <LevelBadge level={s.assessment.level} small /> : <span className="muted">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {ackFor && (
        <AckModal
          s={ackFor}
          onClose={() => setAckFor(null)}
          onSave={(note) => {
            updateProject(
              (p) => {
                p.acks.push({ id: uid(), instrumentId: ackFor.inst.id, readingId: ackFor.latest!.readingId, level: ackFor.assessment.level, ackAt: nowLocal(), by: userName || undefined, note });
              },
              { action: 'Xác nhận cảnh báo', detail: `${ackFor.inst.code} — ${LEVEL_LABEL[ackFor.assessment.level]}: ${note}` },
            );
            setAckFor(null);
          }}
        />
      )}
    </div>
  );
}

function AckModal({ s, onClose, onSave }: { s: InstrumentSummary; onClose: () => void; onSave: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <Modal title={`Xác nhận cảnh báo ${s.inst.code}`} onClose={onClose}>
      <p>{describe(s)}</p>
      <Field label="Ghi chú xử lý">
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Đã báo TVGS, tăng tần suất đo lên 2 lần/ngày" />
      </Field>
      <div className="actions">
        <button className="btn" onClick={onClose}>
          Hủy
        </button>
        <button className="btn primary" onClick={() => onSave(note)}>
          Xác nhận
        </button>
      </div>
    </Modal>
  );
}

export function SitePlan({ image, sums, onPick, selectedId }: { image: string; sums: InstrumentSummary[]; onPick?: (x: number, y: number) => void; selectedId?: string }) {
  return (
    <div
      className={`plan${onPick ? ' picking' : ''}`}
      onClick={(e) => {
        if (!onPick) return;
        const r = e.currentTarget.getBoundingClientRect();
        onPick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }}
    >
      <img src={image} alt="Mặt bằng bố trí điểm đo" draggable={false} />
      {sums
        .filter((s) => s.inst.planPos)
        .map((s) => (
          <span
            key={s.inst.id}
            className={`pin pin-${s.inst.type}${s.inst.id === selectedId ? ' selected' : ''}`}
            style={{ left: `${s.inst.planPos!.x * 100}%`, top: `${s.inst.planPos!.y * 100}%`, background: s.latest ? LEVEL_COLOR[s.assessment.level] : '#94a3b8' }}
            title={`${s.inst.code}${s.latest ? ' — ' + LEVEL_LABEL[s.assessment.level] : ''}`}
          >
            <span className="pin-label">{s.inst.code}</span>
          </span>
        ))}
    </div>
  );
}

export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      <div className="page-actions">{children}</div>
    </div>
  );
}
