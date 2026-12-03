import { useMemo, useState } from 'react';
import {
  incChecksumIssues,
  incDepthMismatch,
  instrumentSeries,
  isSpike,
  summarize,
  validReadings,
} from '../../core/calc';
import { incProfileOption } from '../../core/charts';
import { parseIncText, parseScalarBulk, type ScalarItem } from '../../core/parse';
import type { IncRow, Instrument, Project, Reading } from '../../core/types';
import { QUANTITY_OF, QUANTITY_UNIT, TYPE_SHORT } from '../../core/types';
import { fmtDateTime, fmtNum, fmtRaw, nowLocal, parseNum, uid } from '../../core/util';
import type { PageProps } from '../App';
import { PageHead } from './Dashboard';
import { EChart, Empty, Field, LevelBadge, Modal, readFileText } from './ui';

type Tab = 'inc' | 'scalar' | 'bulk' | 'history';

export function DataEntry(props: PageProps) {
  const { project, go } = props;
  const hasInc = project.instruments.some((i) => i.type === 'INC');
  const hasScalar = project.instruments.some((i) => i.type !== 'INC');
  const [tab, setTab] = useState<Tab>(hasScalar && !hasInc ? 'scalar' : 'inc');
  if (project.instruments.length === 0)
    return (
      <div className="page">
        <PageHead title="Nhập số liệu" />
        <Empty title="Chưa có điểm đo">
          <button className="btn primary" onClick={() => go('instruments')}>
            Khai báo điểm đo
          </button>
        </Empty>
      </div>
    );
  return (
    <div className="page">
      <PageHead title="Nhập số liệu" />
      <div className="tabs">
        <button className={tab === 'inc' ? 'on' : ''} onClick={() => setTab('inc')}>
          Đo nghiêng (inclinometer)
        </button>
        <button className={tab === 'scalar' ? 'on' : ''} onClick={() => setTab('scalar')}>
          Piezometer & mốc lún
        </button>
        <button className={tab === 'bulk' ? 'on' : ''} onClick={() => setTab('bulk')}>
          Nhập file hàng loạt
        </button>
        <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
          Lịch sử & sửa số liệu
        </button>
      </div>
      {tab === 'inc' && <IncEntry {...props} />}
      {tab === 'scalar' && <ScalarEntry {...props} />}
      {tab === 'bulk' && <BulkEntry {...props} />}
      {tab === 'history' && <History {...props} />}
    </div>
  );
}

function withReading(project: Project, r: Reading): Project {
  return { ...project, readings: [...project.readings, r] };
}

// ---------------- Inclinometer ----------------

function IncEntry({ project, updateProject, userName }: PageProps) {
  const incs = project.instruments.filter((i) => i.type === 'INC' && i.status === 'active');
  const [instId, setInstId] = useState(incs[0]?.id ?? '');
  const [time, setTime] = useState(nowLocal());
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const inst = project.instruments.find((i) => i.id === instId);

  const parsed = useMemo(() => (text.trim() ? parseIncText(text) : null), [text]);
  const preview = useMemo(() => {
    if (!inst || !parsed || parsed.items.length === 0) return null;
    const prior = validReadings(project, inst.id);
    const r: Reading = { id: 'preview', instrumentId: inst.id, time, rows: parsed.items };
    const s = summarize(withReading(project, r), inst);
    const base = prior[0]?.rows ?? [];
    return {
      s,
      isBaseline: prior.length === 0 || time < prior[0].time,
      checksum: incChecksumIssues(parsed.items, project.checksumTolerance),
      mismatch: prior.length ? incDepthMismatch(parsed.items, base) : { missing: [], extra: [] },
      duplicate: prior.some((x) => x.time === time),
    };
  }, [inst, parsed, project, time]);

  if (!incs.length) return <Empty title="Chưa có inclinometer đang hoạt động" />;

  const save = () => {
    if (!inst || !parsed?.items.length) return;
    const r: Reading = { id: uid(), instrumentId: inst.id, time, by: userName || undefined, note: note || undefined, rows: parsed.items };
    updateProject((p) => p.readings.push(r), { action: 'Nhập số liệu đo nghiêng', detail: `${inst.code} ${fmtDateTime(time)} (${parsed.items.length} độ sâu)` });
    setSaved(`Đã lưu ${inst.code} lúc ${fmtDateTime(time)}.`);
    setText('');
    setNote('');
  };

  return (
    <div className="entry-grid">
      <section className="card">
        <div className="form-row">
          <Field label="Điểm đo">
            <select value={instId} onChange={(e) => setInstId(e.target.value)}>
              {incs.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} {i.group ? `— ${i.group}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Thời điểm đo">
            <input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Số liệu đọc" hint="Dán từ Excel hoặc chọn file CSV/TXT xuất từ bộ đọc. Cột: Độ sâu, A0 (A+), A180 (A−), B0 (B+), B180 (B−).">
          <textarea className="mono" rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Depth\tA0\tA180\tB0\tB180\n0.5\t152\t-140\t31\t-27\n1.0\t...'} />
        </Field>
        <div className="form-row">
          <label className="btn ghost file-btn">
            Chọn file…
            <input type="file" accept=".csv,.txt,.tsv,.dat,.gkn,.rpp" hidden onChange={async (e) => e.target.files?.[0] && setText(await readFileText(e.target.files[0]))} />
          </label>
          <Field label="Ghi chú">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tùy chọn" />
          </Field>
        </div>
        {saved && <p className="note ok">{saved}</p>}
      </section>
      <section className="card">
        <h3>Kiểm tra trước khi lưu</h3>
        {!parsed && <p className="muted">Dán số liệu để xem kết quả tính ngay.</p>}
        {parsed && (
          <>
            <ul className="checks">
              <li className={parsed.items.length ? 'ok' : 'bad'}>{parsed.items.length} độ sâu đọc được</li>
              {parsed.warnings.map((w, i) => (
                <li key={i} className="warn">
                  {w}
                </li>
              ))}
              {preview?.isBaseline && <li className="warn">Đây là lần đo đầu tiên — sẽ dùng làm baseline (chuyển vị = 0).</li>}
              {preview?.duplicate && <li className="bad">Đã có lần đo cùng thời điểm cho điểm này.</li>}
              {preview && preview.mismatch.missing.length > 0 && (
                <li className="warn">Thiếu {preview.mismatch.missing.length} độ sâu so với baseline: {preview.mismatch.missing.slice(0, 6).join(', ')}{preview.mismatch.missing.length > 6 ? '…' : ''}</li>
              )}
              {preview && preview.checksum.length > 0 ? (
                <li className="warn">
                  Checksum lệch quá {project.checksumTolerance} tại {preview.checksum.length} vị trí:{' '}
                  {preview.checksum.slice(0, 5).map((c) => `${c.axis} ${c.depth} m`).join(', ')}
                </li>
              ) : (
                parsed.items.length > 0 && <li className="ok">Checksum A0+A180, B0+B180 ổn định</li>
              )}
            </ul>
            {preview && preview.s.latest && (
              <>
                <div className="result-line">
                  Chuyển vị lớn nhất <b>{fmtNum(preview.s.latest.metric, 1)} mm</b> tại {fmtNum(preview.s.latest.maxDepth, 1)} m
                  {preview.s.rate !== null && <> · tốc độ {fmtNum(preview.s.rate, 2)} mm/ngày</>} <LevelBadge level={preview.s.assessment.level} />
                </div>
                {inst && preview.s.series.length > 1 && (
                  <EChart height={360} option={incProfileOption(inst, preview.s.series.slice(-4), 'A', preview.s.threshold)} />
                )}
              </>
            )}
            <div className="actions">
              <button className="btn primary" disabled={!parsed.items.length || preview?.duplicate} onClick={save}>
                Lưu lần đo
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

// ---------------- Piezometer & mốc lún ----------------

interface CellVal {
  value: string;
  temp: string;
}

function ScalarEntry({ project, updateProject, userName }: PageProps) {
  const insts = project.instruments
    .filter((i) => i.type !== 'INC' && i.status === 'active')
    .sort((a, b) => a.type.localeCompare(b.type) || a.code.localeCompare(b.code, 'vi', { numeric: true }));
  const [time, setTime] = useState(nowLocal());
  const [vals, setVals] = useState<Record<string, CellVal>>({});
  const [saved, setSaved] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      insts.map((inst) => {
        const prior = validReadings(project, inst.id);
        const last = prior.at(-1);
        const v = vals[inst.id];
        const value = parseNum(v?.value);
        let s = null;
        let spike = false;
        if (value !== undefined) {
          const r: Reading = { id: 'preview', instrumentId: inst.id, time, value, temp: parseNum(v?.temp) };
          s = summarize(withReading(project, r), inst);
          const hist = instrumentSeries(project, inst).map((x) => x.metric);
          if (s.latest) spike = isSpike(hist, s.latest.metric);
        }
        return { inst, last, value, s, spike, duplicate: prior.some((x) => x.time === time) };
      }),
    [insts, project, vals, time],
  );

  if (!insts.length) return <Empty title="Chưa có piezometer hoặc mốc lún đang hoạt động" />;

  const setCell = (id: string, k: keyof CellVal, v: string) => setVals((s) => ({ ...s, [id]: { ...{ value: '', temp: '' }, ...s[id], [k]: v } }));

  const onPaste = (startIdx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const t = e.clipboardData.getData('text');
    if (!/[\n\t]/.test(t.trim())) return;
    e.preventDefault();
    const lines = t.replace(/\r/g, '').split('\n').filter((l, i, a) => l !== '' || i < a.length - 1);
    setVals((s) => {
      const next = { ...s };
      lines.forEach((line, i) => {
        const inst = insts[startIdx + i];
        if (!inst) return;
        const [v, tmp] = line.split('\t');
        next[inst.id] = { value: v?.trim() ?? '', temp: tmp?.trim() ?? next[inst.id]?.temp ?? '' };
      });
      return next;
    });
  };

  const ready = rows.filter((r) => r.value !== undefined && !r.duplicate);
  const save = () => {
    const list: Reading[] = ready.map((r) => ({
      id: uid(),
      instrumentId: r.inst.id,
      time,
      by: userName || undefined,
      value: r.value,
      temp: parseNum(vals[r.inst.id]?.temp),
    }));
    updateProject((p) => p.readings.push(...list), { action: 'Nhập số liệu piezometer/mốc lún', detail: `${list.length} điểm lúc ${fmtDateTime(time)}` });
    setSaved(`Đã lưu ${list.length} điểm lúc ${fmtDateTime(time)}.`);
    setVals({});
  };

  return (
    <section className="card">
      <div className="form-row">
        <Field label="Thời điểm đo (áp dụng cho cả bảng)">
          <input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <p className="muted small-text">
          Piezometer dây rung: nhập số đọc (digit) và nhiệt độ. Ống đo mực nước hở: nhập độ sâu mực nước từ miệng ống (m). Mốc lún: nhập cao độ (m). Có thể dán cả cột từ Excel.
        </p>
      </div>
      <div className="table-wrap">
        <table className="grid entry">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Loại</th>
              <th>Lần trước</th>
              <th className="num">Số đọc trước</th>
              <th>Số đọc mới</th>
              <th>Nhiệt độ °C</th>
              <th className="num">Kết quả</th>
              <th className="num">Tốc độ /ngày</th>
              <th>Mức</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const q = QUANTITY_OF[r.inst.type];
              const unit = QUANTITY_UNIT[q];
              const d = q === 'level' ? 2 : 1;
              const vw = r.inst.type === 'PZ' && r.inst.pz?.mode === 'vw';
              return (
                <tr key={r.inst.id}>
                  <td>
                    <b>{r.inst.code}</b>
                  </td>
                  <td>{r.inst.type === 'PZ' ? (vw ? 'PZ dây rung' : 'Ống đo MN') : TYPE_SHORT[r.inst.type]}</td>
                  <td>{r.last ? fmtDateTime(r.last.time) : <span className="muted">baseline</span>}</td>
                  <td className="num">{r.last ? fmtRaw(r.last.value) : '—'}</td>
                  <td>
                    <input
                      className={`cell-input${r.spike ? ' warn' : ''}`}
                      inputMode="decimal"
                      value={vals[r.inst.id]?.value ?? ''}
                      onChange={(e) => setCell(r.inst.id, 'value', e.target.value)}
                      onPaste={(e) => onPaste(idx, e)}
                      placeholder={r.inst.type === 'SM' ? 'cao độ m' : vw ? 'digit' : 'sâu MN m'}
                    />
                  </td>
                  <td>{vw && <input className="cell-input short" inputMode="decimal" value={vals[r.inst.id]?.temp ?? ''} onChange={(e) => setCell(r.inst.id, 'temp', e.target.value)} />}</td>
                  <td className="num">
                    {r.s?.latest ? (
                      <>
                        {fmtNum(r.s.latest.metric, d, q === 'level')} {unit}
                        {r.spike && <span className="warn-text" title="Thay đổi lớn bất thường so với các lần trước — kiểm tra lại số đọc"> ⚠ bất thường</span>}
                        {r.duplicate && <span className="warn-text"> trùng thời điểm</span>}
                      </>
                    ) : (
                      ''
                    )}
                  </td>
                  <td className="num">{r.s ? fmtNum(r.s.rate, d + 1) : ''}</td>
                  <td>{r.s?.latest && <LevelBadge level={r.s.assessment.level} small />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="actions">
        {saved && <span className="note ok">{saved}</span>}
        <button className="btn primary" disabled={!ready.length} onClick={save}>
          Lưu {ready.length} điểm
        </button>
      </div>
    </section>
  );
}

// ---------------- Nhập hàng loạt ----------------

function BulkEntry({ project, updateProject, userName }: PageProps) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const parsed = useMemo(() => (text.trim() ? parseScalarBulk(text, project.instruments) : null), [text, project.instruments]);
  const dupKey = (x: { instrumentId: string; time: string }) => x.instrumentId + '|' + x.time;
  const existing = useMemo(() => new Set(project.readings.filter((r) => !r.deleted).map(dupKey)), [project.readings]);
  const fresh: ScalarItem[] = parsed ? parsed.items.filter((i) => !existing.has(dupKey(i))) : [];

  const save = () => {
    const list: Reading[] = fresh.map((i) => ({ id: uid(), instrumentId: i.instrumentId, time: i.time, value: i.value, temp: i.temp, by: userName || undefined }));
    updateProject((p) => p.readings.push(...list), { action: 'Nhập file hàng loạt', detail: `${list.length} lần đo` });
    setSaved(`Đã lưu ${list.length} lần đo.`);
    setText('');
  };

  return (
    <div className="entry-grid">
      <section className="card">
        <Field label="Bảng số liệu" hint="Cột: Mã điểm, Ngày giờ (dd/mm/yyyy hh:mm), Giá trị, Nhiệt độ (tùy chọn). Dùng cho piezometer và mốc lún, nhiều ngày một lúc.">
          <textarea className="mono" rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Mã điểm,Ngày giờ,Giá trị,Nhiệt độ\nSM-01,03/12/2026 08:00,3.4521,\nPZ-01,03/12/2026 08:30,8123,26.5'} />
        </Field>
        <label className="btn ghost file-btn">
          Chọn file CSV…
          <input type="file" accept=".csv,.txt,.tsv" hidden onChange={async (e) => e.target.files?.[0] && setText(await readFileText(e.target.files[0]))} />
        </label>
        {saved && <p className="note ok">{saved}</p>}
      </section>
      <section className="card">
        <h3>Xem trước</h3>
        {!parsed && <p className="muted">Chưa có dữ liệu.</p>}
        {parsed && (
          <>
            <ul className="checks">
              <li className="ok">{parsed.items.length} dòng hợp lệ, {fresh.length} dòng mới</li>
              {parsed.items.length > fresh.length && <li className="warn">{parsed.items.length - fresh.length} dòng trùng thời điểm đã có — sẽ bỏ qua</li>}
              {parsed.warnings.slice(0, 12).map((w, i) => (
                <li key={i} className="warn">
                  {w}
                </li>
              ))}
            </ul>
            <div className="table-wrap short">
              <table className="grid">
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Thời điểm</th>
                    <th className="num">Giá trị</th>
                    <th className="num">Nhiệt độ</th>
                  </tr>
                </thead>
                <tbody>
                  {fresh.slice(0, 200).map((i, k) => (
                    <tr key={k}>
                      <td>{i.code}</td>
                      <td>{fmtDateTime(i.time)}</td>
                      <td className="num">{i.value}</td>
                      <td className="num">{i.temp ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="actions">
              <button className="btn primary" disabled={!fresh.length} onClick={save}>
                Lưu {fresh.length} lần đo
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

// ---------------- Lịch sử ----------------

function History({ project, updateProject, userName }: PageProps) {
  const [instId, setInstId] = useState(project.instruments[0]?.id ?? '');
  const [editing, setEditing] = useState<Reading | null>(null);
  const inst = project.instruments.find((i) => i.id === instId);
  const list = project.readings
    .filter((r) => r.instrumentId === instId && !r.deleted)
    .sort((a, b) => b.time.localeCompare(a.time));
  const series = useMemo(() => (inst ? new Map(instrumentSeries(project, inst).map((p) => [p.readingId, p])) : new Map()), [project, inst]);
  const baselineId = inst ? validReadings(project, inst.id)[0]?.id : undefined;

  const toggle = (r: Reading) =>
    updateProject(
      (p) => {
        p.readings = p.readings.map((x) => (x.id === r.id ? { ...x, excluded: !x.excluded } : x));
      },
      { action: r.excluded ? 'Đưa lần đo vào tính toán' : 'Loại lần đo khỏi tính toán', detail: `${inst?.code} ${fmtDateTime(r.time)}` },
    );
  const remove = (r: Reading) => {
    if (!confirm(`Xóa lần đo ${inst?.code} lúc ${fmtDateTime(r.time)}? Lần đo vẫn được lưu vết trong nhật ký.`)) return;
    updateProject(
      (p) => {
        p.readings = p.readings.map((x) => (x.id === r.id ? { ...x, deleted: true } : x));
      },
      { action: 'Xóa lần đo', detail: `${inst?.code} ${fmtDateTime(r.time)}` },
    );
  };

  return (
    <section className="card">
      <div className="form-row">
        <Field label="Điểm đo">
          <select value={instId} onChange={(e) => setInstId(e.target.value)}>
            {project.instruments.map((i) => (
              <option key={i.id} value={i.id}>
                {i.code} ({TYPE_SHORT[i.type]})
              </option>
            ))}
          </select>
        </Field>
        <p className="muted small-text">Lần đo bị loại vẫn được lưu nhưng không dùng để tính và vẽ biểu đồ. Sửa số liệu tạo phiên bản mới, giữ bản cũ trong lịch sử.</p>
      </div>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Người đo</th>
              <th className="num">Số đọc</th>
              <th className="num">Kết quả</th>
              <th>Ghi chú</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const pt = series.get(r.id);
              const q = inst ? QUANTITY_OF[inst.type] : 'disp';
              return (
                <tr key={r.id} className={r.excluded ? 'dim' : ''}>
                  <td>{fmtDateTime(r.time)}</td>
                  <td>{r.by}</td>
                  <td className="num">{r.rows ? `${r.rows.length} độ sâu` : fmtRaw(r.value)}</td>
                  <td className="num">{pt ? `${fmtNum(pt.metric, q === 'level' ? 2 : 1, q === 'level')} ${QUANTITY_UNIT[q]}` : '—'}</td>
                  <td>
                    {r.note}
                    {r.history?.length ? <span className="muted"> (đã sửa {r.history.length} lần)</span> : null}
                  </td>
                  <td>{r.id === baselineId ? <span className="tag">Baseline</span> : r.excluded ? <span className="tag muted">Đã loại</span> : ''}</td>
                  <td className="row-actions">
                    <button className="btn small ghost" onClick={() => setEditing(r)}>
                      Sửa
                    </button>
                    <button className="btn small ghost" onClick={() => toggle(r)}>
                      {r.excluded ? 'Dùng lại' : 'Loại'}
                    </button>
                    <button className="btn small ghost danger" onClick={() => remove(r)}>
                      Xóa
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <p className="muted pad">Chưa có lần đo.</p>}
      </div>
      {editing && inst && (
        <EditReading
          inst={inst}
          reading={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            updateProject(
              (p) => {
                p.readings = p.readings.map((x) =>
                  x.id === editing.id
                    ? { ...x, ...patch, history: [...(x.history ?? []), { editedAt: nowLocal(), by: userName || undefined, rows: x.rows, value: x.value, temp: x.temp, time: x.time }] }
                    : x,
                );
              },
              { action: 'Sửa lần đo', detail: `${inst.code} ${fmtDateTime(editing.time)}` },
            );
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}

function EditReading({ inst, reading, onClose, onSave }: { inst: Instrument; reading: Reading; onClose: () => void; onSave: (patch: Partial<Reading>) => void }) {
  const [time, setTime] = useState(reading.time);
  const [value, setValue] = useState(String(reading.value ?? ''));
  const [temp, setTemp] = useState(String(reading.temp ?? ''));
  const [note, setNote] = useState(reading.note ?? '');
  const [text, setText] = useState(() => (reading.rows ? toTsv(reading.rows) : ''));
  const parsed = inst.type === 'INC' ? parseIncText(text) : null;
  const ok = inst.type === 'INC' ? !!parsed?.items.length : parseNum(value) !== undefined;
  return (
    <Modal title={`Sửa lần đo ${inst.code}`} onClose={onClose} wide={inst.type === 'INC'}>
      <div className="form-row">
        <Field label="Thời điểm">
          <input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        {inst.type !== 'INC' && (
          <Field label="Số đọc">
            <input value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
        )}
        {inst.type === 'PZ' && inst.pz?.mode === 'vw' && (
          <Field label="Nhiệt độ °C">
            <input value={temp} onChange={(e) => setTemp(e.target.value)} />
          </Field>
        )}
      </div>
      {inst.type === 'INC' && (
        <Field label={`Số liệu (${parsed?.items.length ?? 0} độ sâu)`}>
          <textarea className="mono" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      )}
      <Field label="Ghi chú">
        <input value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="actions">
        <button className="btn" onClick={onClose}>
          Hủy
        </button>
        <button
          className="btn primary"
          disabled={!ok}
          onClick={() =>
            onSave(
              inst.type === 'INC'
                ? { time, rows: parsed!.items, note: note || undefined }
                : { time, value: parseNum(value), temp: parseNum(temp), note: note || undefined },
            )
          }
        >
          Lưu phiên bản mới
        </button>
      </div>
    </Modal>
  );
}

function toTsv(rows: IncRow[]): string {
  return ['Depth\tA0\tA180\tB0\tB180', ...rows.map((r) => [r.depth, r.a0, r.a180, r.b0, r.b180].join('\t'))].join('\n');
}
