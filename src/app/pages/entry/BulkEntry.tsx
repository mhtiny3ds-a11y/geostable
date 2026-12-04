import { useMemo, useState } from 'react';
import { Field } from '@/app/components/ui';
import { readFileText } from '@/app/lib/files';
import type { PageProps } from '@/app/routes';
import { parseScalarBulk, type ScalarItem } from '@/core/parse';
import type { Reading } from '@/core/types';
import { fmtDateTime, uid } from '@/core/util';

export function BulkEntry({ project, updateProject, userName }: PageProps) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const parsed = useMemo(() => (text.trim() ? parseScalarBulk(text, project.instruments) : null), [text, project.instruments]);
  const dupKey = (x: { instrumentId: string; time: string }) => x.instrumentId + '|' + x.time;
  const existing = useMemo(() => new Set(project.readings.filter((r) => !r.deleted).map(dupKey)), [project.readings]);
  const fresh: ScalarItem[] = parsed ? parsed.items.filter((i) => !existing.has(dupKey(i))) : [];

  const save = () => {
    const list: Reading[] = fresh.map((i) => ({
      id: uid(),
      instrumentId: i.instrumentId,
      time: i.time,
      value: i.value,
      temp: i.temp,
      by: userName || undefined,
    }));
    updateProject((p) => p.readings.push(...list), { action: 'Nhập file hàng loạt', detail: `${list.length} lần đo` });
    setSaved(`Đã lưu ${list.length} lần đo.`);
    setText('');
  };

  return (
    <div className="entry-grid">
      <section className="card">
        <Field
          label="Bảng số liệu"
          hint="Cột: Mã điểm, Ngày giờ (dd/mm/yyyy hh:mm), Giá trị, Nhiệt độ (tùy chọn). Dùng cho piezometer và mốc lún, nhiều ngày một lúc."
        >
          <textarea
            className="mono"
            rows={14}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Mã điểm,Ngày giờ,Giá trị,Nhiệt độ\nSM-01,03/12/2026 08:00,3.4521,\nPZ-01,03/12/2026 08:30,8123,26.5'}
          />
        </Field>
        <label className="btn ghost file-btn">
          Chọn file CSV…
          <input
            type="file"
            accept=".csv,.txt,.tsv"
            hidden
            onChange={async (e) => e.target.files?.[0] && setText(await readFileText(e.target.files[0]))}
          />
        </label>
        {saved && <p className="note ok">{saved}</p>}
      </section>
      <section className="card">
        <h3>Xem trước</h3>
        {!parsed && <p className="muted">Chưa có dữ liệu.</p>}
        {parsed && (
          <>
            <ul className="checks">
              <li className="ok">
                {parsed.items.length} dòng hợp lệ, {fresh.length} dòng mới
              </li>
              {parsed.items.length > fresh.length && (
                <li className="warn">{parsed.items.length - fresh.length} dòng trùng thời điểm đã có — sẽ bỏ qua</li>
              )}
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
