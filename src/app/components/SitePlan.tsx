import type { InstrumentSummary } from '@/core/calc';
import { LEVEL_COLOR } from '@/core/charts';
import { LEVEL_LABEL } from '@/core/types';

export function SitePlan({
  image,
  sums,
  onPick,
  selectedId,
}: {
  image: string;
  sums: InstrumentSummary[];
  onPick?: (x: number, y: number) => void;
  selectedId?: string;
}) {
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
            style={{
              left: `${s.inst.planPos!.x * 100}%`,
              top: `${s.inst.planPos!.y * 100}%`,
              background: s.latest ? LEVEL_COLOR[s.assessment.level] : '#94a3b8',
            }}
            title={`${s.inst.code}${s.latest ? ' — ' + LEVEL_LABEL[s.assessment.level] : ''}`}
          >
            <span className="pin-label">{s.inst.code}</span>
          </span>
        ))}
    </div>
  );
}
