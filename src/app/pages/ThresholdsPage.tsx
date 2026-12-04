import { useEffect, useState } from 'react';
import { PageHead } from '@/app/components/PageHead';
import { Field, Modal } from '@/app/components/ui';
import type { PageProps } from '@/app/routes';
import {
  type InstrumentType,
  QUANTITY_LABEL,
  QUANTITY_OF,
  QUANTITY_UNIT,
  type Threshold,
  type ThresholdScope,
  TYPE_SHORT,
} from '@/core/types';
import { parseNum, uid } from '@/core/util';

export function ThresholdsPage({ project, updateProject }: PageProps) {
  const [adding, setAdding] = useState(false);
  const typeOf = (t: Threshold): InstrumentType =>
    t.scope.kind === 'instrument'
      ? (project.instruments.find((i) => i.id === (t.scope as { instrumentId: string }).instrumentId)?.type ?? 'INC')
      : t.scope.type;
  const scopeText = (s: ThresholdScope) =>
    s.kind === 'type'
      ? `Tất cả ${TYPE_SHORT[s.type]}`
      : s.kind === 'group'
        ? `Nhóm “${s.group}” (${TYPE_SHORT[s.type]})`
        : `Riêng ${project.instruments.find((i) => i.id === s.instrumentId)?.code ?? '?'}`;
  const rank = (t: Threshold) => (t.scope.kind === 'type' ? 0 : t.scope.kind === 'group' ? 1 : 2);
  const list = [...project.thresholds].sort((a, b) => typeOf(a).localeCompare(typeOf(b)) || rank(a) - rank(b));

  // Giữ quan hệ 0 < Chú ý < Cảnh báo < 100% và giá trị cho phép > 0; giá trị nhập sai bị bỏ qua
  const valid = (t: Threshold) =>
    t.allowed > 0 && (t.rate === undefined || t.rate > 0) && t.alertPct > 0 && t.alertPct < t.actionPct && t.actionPct < 100;
  const patch = (id: string, p: Partial<Threshold>) =>
    updateProject(
      (pr) => {
        pr.thresholds = pr.thresholds.map((t) => (t.id === id && valid({ ...t, ...p }) ? { ...t, ...p } : t));
      },
      { action: 'Sửa ngưỡng', detail: JSON.stringify(p) },
    );

  return (
    <div className="page">
      <PageHead title="Ngưỡng cảnh báo">
        <button className="btn primary" onClick={() => setAdding(true)}>
          Thêm ngưỡng
        </button>
      </PageHead>
      <p className="lead">
        Nhập giá trị cho phép theo hồ sơ thiết kế biện pháp thi công. Ngưỡng riêng của điểm đo được ưu tiên hơn ngưỡng nhóm, ngưỡng nhóm ưu
        tiên hơn ngưỡng theo loại. Một điểm được xếp mức cao nhất giữa giá trị tuyệt đối và tốc độ.
      </p>
      <section className="card">
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Áp dụng cho</th>
                <th>Đại lượng</th>
                <th className="num">Giá trị cho phép</th>
                <th className="num">Tốc độ cho phép /ngày</th>
                <th className="num">Chú ý từ (%)</th>
                <th className="num">Cảnh báo từ (%)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((t) => {
                const q = QUANTITY_OF[typeOf(t)];
                const unit = QUANTITY_UNIT[q];
                return (
                  <tr key={t.id}>
                    <td>
                      <b>{scopeText(t.scope)}</b>
                    </td>
                    <td>{QUANTITY_LABEL[q]}</td>
                    <td className="num">
                      <NumInput value={t.allowed} onCommit={(v) => v !== undefined && v > 0 && patch(t.id, { allowed: v })} /> {unit}
                    </td>
                    <td className="num">
                      <NumInput value={t.rate} allowEmpty onCommit={(v) => patch(t.id, { rate: v })} /> {unit}
                    </td>
                    <td className="num">
                      <NumInput value={t.alertPct} onCommit={(v) => v !== undefined && patch(t.id, { alertPct: v })} />
                    </td>
                    <td className="num">
                      <NumInput value={t.actionPct} onCommit={(v) => v !== undefined && patch(t.id, { actionPct: v })} />
                    </td>
                    <td className="row-actions">
                      <button
                        className="btn small ghost danger"
                        onClick={() =>
                          confirm(`Xóa ngưỡng “${scopeText(t.scope)}”?`) &&
                          updateProject(
                            (p) => {
                              p.thresholds = p.thresholds.filter((x) => x.id !== t.id);
                            },
                            { action: 'Xóa ngưỡng', detail: scopeText(t.scope) },
                          )
                        }
                      >
                        Xóa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="level-legend">
          <span>
            <b>Chú ý</b>: ≥ % Chú ý × giá trị cho phép
          </span>
          <span>
            <b>Cảnh báo</b>: ≥ % Cảnh báo × giá trị cho phép
          </span>
          <span>
            <b>Báo động</b>: ≥ 100% giá trị cho phép
          </span>
          <span>Tốc độ được xếp mức theo cùng tỉ lệ.</span>
        </div>
        <p className="muted small-text">
          Piezometer: so sánh độ thay đổi mực nước so với lần đo đầu tiên (m). Mốc lún: độ lún tích lũy (mm). Inclinometer: chuyển vị ngang
          tổng hợp lớn nhất dọc ống (mm).
        </p>
      </section>
      {adding && (
        <AddThreshold
          project={project}
          onClose={() => setAdding(false)}
          onSave={(t) => {
            updateProject((p) => p.thresholds.push(t), { action: 'Thêm ngưỡng' });
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}

function NumInput({
  value,
  onCommit,
  allowEmpty,
}: {
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  allowEmpty?: boolean;
}) {
  const text = value === undefined ? '' : String(value);
  const [v, setV] = useState(text);
  useEffect(() => setV(text), [text]);
  const commit = () => {
    const n = parseNum(v);
    // Hiển thị lại giá trị đang lưu; nếu thay đổi được chấp nhận, ô sẽ cập nhật theo giá trị mới
    setV(text);
    if ((n !== undefined || allowEmpty) && n !== value) onCommit(n);
  };
  return (
    <input
      className="cell-input short"
      value={v}
      inputMode="decimal"
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

function AddThreshold({
  project,
  onClose,
  onSave,
}: {
  project: PageProps['project'];
  onClose: () => void;
  onSave: (t: Threshold) => void;
}) {
  const [kind, setKind] = useState<'type' | 'group' | 'instrument'>('instrument');
  const [type, setType] = useState<InstrumentType>('INC');
  const [group, setGroup] = useState('');
  const [instId, setInstId] = useState(project.instruments[0]?.id ?? '');
  const [allowed, setAllowed] = useState('');
  const [rate, setRate] = useState('');
  const groups = [...new Set(project.instruments.filter((i) => i.type === type && i.group).map((i) => i.group!))];
  const effType = kind === 'instrument' ? (project.instruments.find((i) => i.id === instId)?.type ?? 'INC') : type;
  const unit = QUANTITY_UNIT[QUANTITY_OF[effType]];
  const scope: ThresholdScope | null =
    kind === 'type'
      ? { kind, type }
      : kind === 'group'
        ? group
          ? { kind, type, group }
          : null
        : instId
          ? { kind, instrumentId: instId }
          : null;
  const a = parseNum(allowed);
  return (
    <Modal title="Thêm ngưỡng" onClose={onClose}>
      <Field label="Áp dụng cho">
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="instrument">Một điểm đo</option>
          <option value="group">Một nhóm điểm đo</option>
          <option value="type">Tất cả điểm cùng loại</option>
        </select>
      </Field>
      {kind === 'instrument' ? (
        <Field label="Điểm đo">
          <select value={instId} onChange={(e) => setInstId(e.target.value)}>
            {project.instruments.map((i) => (
              <option key={i.id} value={i.id}>
                {i.code}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <Field label="Loại">
          <select value={type} onChange={(e) => setType(e.target.value as InstrumentType)}>
            {(['INC', 'PZ', 'SM'] as const).map((t) => (
              <option key={t} value={t}>
                {TYPE_SHORT[t]}
              </option>
            ))}
          </select>
        </Field>
      )}
      {kind === 'group' && (
        <Field label="Nhóm" hint={groups.length ? undefined : 'Chưa có điểm đo nào thuộc nhóm — đặt nhóm ở trang Điểm đo'}>
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">— chọn —</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </Field>
      )}
      <div className="form-row">
        <Field label={`Giá trị cho phép (${unit})`}>
          <input value={allowed} onChange={(e) => setAllowed(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label={`Tốc độ cho phép (${unit}/ngày)`}>
          <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="bỏ trống nếu không xét" />
        </Field>
      </div>
      <div className="actions">
        <button className="btn" onClick={onClose}>
          Hủy
        </button>
        <button
          className="btn primary"
          disabled={!scope || !a || a <= 0}
          onClick={() => onSave({ id: uid(), scope: scope!, allowed: a!, rate: parseNum(rate), alertPct: 70, actionPct: 85 })}
        >
          Thêm
        </button>
      </div>
    </Modal>
  );
}
