import { useMemo, useState } from 'react';
import { EChart } from '@/app/components/EChart';
import { PageHead } from '@/app/components/PageHead';
import { Empty, Field } from '@/app/components/ui';
import type { PageProps } from '@/app/routes';
import { summarizeAll } from '@/core/calc';
import { incProfileOption, pickReadings, settleDistanceOption, timeOption } from '@/core/charts';
import type { InstrumentType } from '@/core/types';

type Kind = 'profile' | 'INC' | 'PZ' | 'SM' | 'dist';

export function ChartsPage({ project }: PageProps) {
  const sums = useMemo(() => summarizeAll(project), [project]);
  const has = (t: InstrumentType) => sums.some((s) => s.inst.type === t && s.series.length);
  const [kind, setKind] = useState<Kind>(has('INC') ? 'profile' : has('PZ') ? 'PZ' : 'SM');
  const incs = sums.filter((s) => s.inst.type === 'INC' && s.series.length > 1);
  const [incId, setIncId] = useState(incs[0]?.inst.id ?? '');
  const [axis, setAxis] = useState<'A' | 'B' | 'R'>('A');
  const [count, setCount] = useState(8);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const option = useMemo(() => {
    if (kind === 'profile') {
      const s = incs.find((x) => x.inst.id === incId) ?? incs[0];
      if (!s) return null;
      return incProfileOption(s.inst, pickReadings(s.series, count), axis, s.threshold);
    }
    if (kind === 'dist') return settleDistanceOption(sums);
    const list = sums.filter((s) => s.inst.type === kind && s.series.length && !hidden.has(s.inst.id));
    if (!list.length) return null;
    const limits = [...new Set(list.map((s) => s.threshold?.allowed).filter((x): x is number => !!x))];
    if (kind === 'INC')
      return timeOption(
        'Chuyển vị ngang lớn nhất theo thời gian',
        'mm',
        list.map((s) => ({ name: s.inst.code, points: s.series.map((p) => ({ time: p.time, value: p.metric })) })),
        project,
        { limits: limits.length === 1 ? limits : [] },
      );
    if (kind === 'PZ')
      return timeOption(
        'Cao độ mực nước theo thời gian',
        'm',
        list.map((s) => ({ name: s.inst.code, points: s.series.map((p) => ({ time: p.time, value: p.level ?? 0 })) })),
        project,
        { yName: 'Cao độ (m)' },
      );
    return timeOption(
      'Độ lún theo thời gian',
      'mm',
      list.map((s) => ({ name: s.inst.code, points: s.series.map((p) => ({ time: p.time, value: p.metric })) })),
      project,
      { limits: limits.length === 1 ? limits : [] },
    );
  }, [kind, incs, incId, axis, count, sums, hidden, project]);

  const kinds: { id: Kind; label: string; ok: boolean }[] = [
    { id: 'profile', label: 'Profile đo nghiêng', ok: incs.length > 0 },
    { id: 'INC', label: 'Chuyển vị theo thời gian', ok: has('INC') },
    { id: 'PZ', label: 'Mực nước', ok: has('PZ') },
    { id: 'SM', label: 'Độ lún', ok: has('SM') },
    {
      id: 'dist',
      label: 'Lún theo khoảng cách',
      ok: sums.filter((s) => s.inst.type === 'SM' && s.inst.sm?.distanceToEdge !== undefined && s.latest).length >= 2,
    },
  ];

  const typeList = kind === 'INC' || kind === 'PZ' || kind === 'SM' ? sums.filter((s) => s.inst.type === kind && s.series.length) : [];

  return (
    <div className="page">
      <PageHead title="Biểu đồ" />
      <div className="tabs">
        {kinds.map((k) => (
          <button key={k.id} className={kind === k.id ? 'on' : ''} disabled={!k.ok} onClick={() => setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      <section className="card">
        {kind === 'profile' && incs.length > 0 && (
          <div className="form-row">
            <Field label="Ống đo">
              <select value={incId} onChange={(e) => setIncId(e.target.value)}>
                {incs.map((s) => (
                  <option key={s.inst.id} value={s.inst.id}>
                    {s.inst.code}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Trục">
              <div className="seg">
                {(['A', 'B', 'R'] as const).map((a) => (
                  <button key={a} className={axis === a ? 'on' : ''} onClick={() => setAxis(a)}>
                    {a === 'R' ? 'Tổng hợp' : `Trục ${a}`}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Số lần đo hiển thị">
              <select value={count} onChange={(e) => setCount(+e.target.value)}>
                {[4, 6, 8, 12].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        {typeList.length > 1 && (
          <div className="chips">
            {typeList.map((s) => (
              <label key={s.inst.id} className={`chip${hidden.has(s.inst.id) ? '' : ' on'}`}>
                <input
                  type="checkbox"
                  checked={!hidden.has(s.inst.id)}
                  onChange={() =>
                    setHidden((h) => {
                      const n = new Set(h);
                      if (!n.delete(s.inst.id)) n.add(s.inst.id);
                      return n;
                    })
                  }
                />
                {s.inst.code}
              </label>
            ))}
          </div>
        )}
        {option ? <EChart option={option} height={kind === 'profile' ? 640 : 460} /> : <Empty title="Chưa đủ số liệu để vẽ biểu đồ này" />}
      </section>
    </div>
  );
}
