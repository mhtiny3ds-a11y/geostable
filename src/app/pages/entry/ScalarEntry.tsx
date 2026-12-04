import { type ClipboardEvent, useMemo, useState } from 'react';
import { Empty, Field, LevelBadge } from '@/app/components/ui';
import { withReading } from '@/app/pages/entry/preview';
import type { PageProps } from '@/app/routes';
import { instrumentSeries, isSpike, summarize, validReadings } from '@/core/calc';
import { QUANTITY_OF, QUANTITY_UNIT, type Reading, TYPE_SHORT } from '@/core/types';
import { fmtDateTime, fmtNum, fmtRaw, nowLocal, parseNum, uid } from '@/core/util';

interface CellVal {
  value: string;
  temp: string;
}

export function ScalarEntry({ project, updateProject, userName }: PageProps) {
  const insts = useMemo(
    () =>
      project.instruments
        .filter((i) => i.type !== 'INC' && i.status === 'active')
        .sort((a, b) => a.type.localeCompare(b.type) || a.code.localeCompare(b.code, 'vi', { numeric: true })),
    [project.instruments],
  );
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

  const setCell = (id: string, k: keyof CellVal, v: string) =>
    setVals((s) => ({ ...s, [id]: { ...{ value: '', temp: '' }, ...s[id], [k]: v } }));

  const onPaste = (startIdx: number, e: ClipboardEvent<HTMLInputElement>) => {
    const t = e.clipboardData.getData('text');
    if (!/[\n\t]/.test(t.trim())) return;
    e.preventDefault();
    const lines = t
      .replace(/\r/g, '')
      .split('\n')
      .filter((l, i, a) => l !== '' || i < a.length - 1);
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
    updateProject((p) => p.readings.push(...list), {
      action: 'Nhập số liệu piezometer/mốc lún',
      detail: `${list.length} điểm lúc ${fmtDateTime(time)}`,
    });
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
          Piezometer dây rung: nhập số đọc (digit) và nhiệt độ. Ống đo mực nước hở: nhập độ sâu mực nước từ miệng ống (m). Mốc lún: nhập cao
          độ (m). Có thể dán cả cột từ Excel.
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
                  <td>
                    {vw && (
                      <input
                        className="cell-input short"
                        inputMode="decimal"
                        value={vals[r.inst.id]?.temp ?? ''}
                        onChange={(e) => setCell(r.inst.id, 'temp', e.target.value)}
                      />
                    )}
                  </td>
                  <td className="num">
                    {r.s?.latest ? (
                      <>
                        {fmtNum(r.s.latest.metric, d, q === 'level')} {unit}
                        {r.spike && (
                          <span className="warn-text" title="Thay đổi lớn bất thường so với các lần trước — kiểm tra lại số đọc">
                            {' '}
                            ⚠ bất thường
                          </span>
                        )}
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
