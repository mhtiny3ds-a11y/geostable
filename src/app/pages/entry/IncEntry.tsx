import { useMemo, useState } from 'react';
import { EChart } from '@/app/components/EChart';
import { Empty, Field, LevelBadge } from '@/app/components/ui';
import { readFileText } from '@/app/lib/files';
import { withReading } from '@/app/pages/entry/preview';
import type { PageProps } from '@/app/routes';
import { incChecksumIssues, incDepthMismatch, summarize, validReadings } from '@/core/calc';
import { incProfileOption } from '@/core/charts';
import { parseIncText } from '@/core/parse';
import type { Reading } from '@/core/types';
import { fmtDateTime, fmtNum, nowLocal, uid } from '@/core/util';

export function IncEntry({ project, updateProject, userName }: PageProps) {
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
    updateProject((p) => p.readings.push(r), {
      action: 'Nhập số liệu đo nghiêng',
      detail: `${inst.code} ${fmtDateTime(time)} (${parsed.items.length} độ sâu)`,
    });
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
        <Field
          label="Số liệu đọc"
          hint="Dán từ Excel hoặc chọn file CSV/TXT xuất từ bộ đọc. Cột: Độ sâu, A0 (A+), A180 (A−), B0 (B+), B180 (B−)."
        >
          <textarea
            className="mono"
            rows={12}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Depth\tA0\tA180\tB0\tB180\n0.5\t152\t-140\t31\t-27\n1.0\t...'}
          />
        </Field>
        <div className="form-row">
          <label className="btn ghost file-btn">
            Chọn file…
            <input
              type="file"
              accept=".csv,.txt,.tsv,.dat,.gkn,.rpp"
              hidden
              onChange={async (e) => e.target.files?.[0] && setText(await readFileText(e.target.files[0]))}
            />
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
                <li className="warn">
                  Thiếu {preview.mismatch.missing.length} độ sâu so với baseline: {preview.mismatch.missing.slice(0, 6).join(', ')}
                  {preview.mismatch.missing.length > 6 ? '…' : ''}
                </li>
              )}
              {preview && preview.checksum.length > 0 ? (
                <li className="warn">
                  Checksum lệch quá {project.checksumTolerance} tại {preview.checksum.length} vị trí:{' '}
                  {preview.checksum
                    .slice(0, 5)
                    .map((c) => `${c.axis} ${c.depth} m`)
                    .join(', ')}
                </li>
              ) : (
                parsed.items.length > 0 && <li className="ok">Checksum A0+A180, B0+B180 ổn định</li>
              )}
            </ul>
            {preview && preview.s.latest && (
              <>
                <div className="result-line">
                  Chuyển vị lớn nhất <b>{fmtNum(preview.s.latest.metric, 1)} mm</b> tại {fmtNum(preview.s.latest.maxDepth, 1)} m
                  {preview.s.rate !== null && <> · tốc độ {fmtNum(preview.s.rate, 2)} mm/ngày</>}{' '}
                  <LevelBadge level={preview.s.assessment.level} />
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
