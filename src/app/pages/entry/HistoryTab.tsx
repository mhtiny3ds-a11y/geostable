import { useMemo, useState } from 'react';
import { Field, Modal } from '@/app/components/ui';
import type { PageProps } from '@/app/routes';
import { instrumentSeries, validReadings } from '@/core/calc';
import { parseIncText } from '@/core/parse';
import { type IncRow, type Instrument, QUANTITY_OF, QUANTITY_UNIT, type Reading, TYPE_SHORT } from '@/core/types';
import { fmtDateTime, fmtNum, fmtRaw, nowLocal, parseNum } from '@/core/util';

export function HistoryTab({ project, updateProject, userName }: PageProps) {
  const [instId, setInstId] = useState(project.instruments[0]?.id ?? '');
  const [editing, setEditing] = useState<Reading | null>(null);
  const inst = project.instruments.find((i) => i.id === instId);
  const list = project.readings.filter((r) => r.instrumentId === instId && !r.deleted).sort((a, b) => b.time.localeCompare(a.time));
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
        <p className="muted small-text">
          Lần đo bị loại vẫn được lưu nhưng không dùng để tính và vẽ biểu đồ. Sửa số liệu tạo phiên bản mới, giữ bản cũ trong lịch sử.
        </p>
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
                  <td>
                    {r.id === baselineId ? (
                      <span className="tag">Baseline</span>
                    ) : r.excluded ? (
                      <span className="tag muted">Đã loại</span>
                    ) : (
                      ''
                    )}
                  </td>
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
                    ? {
                        ...x,
                        ...patch,
                        history: [
                          ...(x.history ?? []),
                          { editedAt: nowLocal(), by: userName || undefined, rows: x.rows, value: x.value, temp: x.temp, time: x.time },
                        ],
                      }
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

function EditReading({
  inst,
  reading,
  onClose,
  onSave,
}: {
  inst: Instrument;
  reading: Reading;
  onClose: () => void;
  onSave: (patch: Partial<Reading>) => void;
}) {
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
