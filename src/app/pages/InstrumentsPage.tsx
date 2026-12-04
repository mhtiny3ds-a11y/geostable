import { type ChangeEvent, useMemo, useState } from 'react';
import { PageHead } from '@/app/components/PageHead';
import { SitePlan } from '@/app/components/SitePlan';
import { Field, Modal } from '@/app/components/ui';
import { readFileText } from '@/app/lib/files';
import type { PageProps } from '@/app/routes';
import { summarizeAll } from '@/core/calc';
import { parseInstruments } from '@/core/parse';
import { type Instrument, type InstrumentStatus, type InstrumentType, STATUS_LABEL, TYPE_LABEL, TYPE_SHORT } from '@/core/types';
import { fmtDate, fmtNum, parseNum, uid } from '@/core/util';

const TEMPLATE =
  'Mã,Loại,Nhóm,X (m),Y (m),Cao độ miệng (m),Ngày lắp,Chiều sâu (m),Bước đọc (m),Hằng số k,Kiểu PZ,Cao độ đầu đo (m),G,K,R0,T0,Khoảng cách mép hố (m)\nIN-01,INC,Tường vây Bắc,,,0.30,01/11/2026,30,0.5,25000,,,,,,,\nPZ-01,PZ,,,,0.40,01/11/2026,,,,dây rung,-20,0.125,0.1,9000,25,\nSM-01,SM,Nhà dân,,,,01/11/2026,,,,,,,,,,4';

export function InstrumentsPage({ project, updateProject }: PageProps) {
  const [edit, setEdit] = useState<Instrument | null>(null);
  const [importing, setImporting] = useState(false);
  const [placing, setPlacing] = useState<string | null>(null);
  const sums = useMemo(() => summarizeAll(project), [project]);
  const list = [...project.instruments].sort(
    (a, b) => a.type.localeCompare(b.type) || a.code.localeCompare(b.code, 'vi', { numeric: true }),
  );
  const counts = (id: string) => project.readings.filter((r) => r.instrumentId === id && !r.deleted).length;

  const saveInst = (i: Instrument) => {
    const exists = project.instruments.some((x) => x.id === i.id);
    updateProject(
      (p) => {
        p.instruments = exists ? p.instruments.map((x) => (x.id === i.id ? i : x)) : [...p.instruments, i];
      },
      { action: exists ? 'Sửa điểm đo' : 'Thêm điểm đo', detail: i.code },
    );
    setEdit(null);
  };

  const remove = (i: Instrument) => {
    const n = counts(i.id);
    if (
      !confirm(
        n
          ? `${i.code} có ${n} lần đo. Xóa điểm đo sẽ xóa cả số liệu. Nên chuyển trạng thái “Ngừng đo” thay vì xóa. Vẫn xóa?`
          : `Xóa ${i.code}?`,
      )
    )
      return;
    updateProject(
      (p) => {
        p.instruments = p.instruments.filter((x) => x.id !== i.id);
        p.readings = p.readings.filter((r) => r.instrumentId !== i.id);
        p.thresholds = p.thresholds.filter((t) => !(t.scope.kind === 'instrument' && t.scope.instrumentId === i.id));
      },
      { action: 'Xóa điểm đo', detail: `${i.code} (${n} lần đo)` },
    );
  };

  const uploadPlan = async (f: File) => {
    const url = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(f);
    });
    updateProject((p) => (p.planImage = url), { action: 'Cập nhật ảnh mặt bằng' });
  };

  return (
    <div className="page">
      <PageHead title="Điểm đo">
        <button className="btn" onClick={() => setImporting(true)}>
          Nhập từ Excel/CSV
        </button>
        <button className="btn primary" onClick={() => setEdit(blank('INC'))}>
          Thêm điểm đo
        </button>
      </PageHead>
      <section className="card">
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Loại</th>
                <th>Nhóm / vị trí</th>
                <th>Thông số</th>
                <th>Ngày lắp</th>
                <th className="num">Lần đo</th>
                <th>Trạng thái</th>
                <th>Mặt bằng</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id} className={i.status !== 'active' ? 'dim' : ''}>
                  <td>
                    <b>{i.code}</b>
                  </td>
                  <td>{TYPE_SHORT[i.type]}</td>
                  <td>{i.group}</td>
                  <td className="small-text">{paramsText(i)}</td>
                  <td>{fmtDate(i.installDate)}</td>
                  <td className="num">{counts(i.id)}</td>
                  <td>{STATUS_LABEL[i.status]}</td>
                  <td>
                    {project.planImage ? (
                      <button
                        className={`btn small ${placing === i.id ? 'primary' : 'ghost'}`}
                        onClick={() => setPlacing(placing === i.id ? null : i.id)}
                      >
                        {placing === i.id ? 'Bấm lên ảnh…' : i.planPos ? 'Đặt lại' : 'Đặt vị trí'}
                      </button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="row-actions">
                    <button className="btn small ghost" onClick={() => setEdit(i)}>
                      Sửa
                    </button>
                    <button className="btn small ghost danger" onClick={() => remove(i)}>
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="muted pad">Chưa có điểm đo. Thêm từng điểm hoặc nhập danh sách từ Excel.</p>}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h3>Ảnh mặt bằng bố trí</h3>
          <div className="page-actions">
            <label className="btn ghost file-btn">
              {project.planImage ? 'Thay ảnh…' : 'Tải ảnh mặt bằng…'}
              <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && uploadPlan(e.target.files[0])} />
            </label>
            {project.planImage && (
              <button
                className="btn ghost danger"
                onClick={() =>
                  confirm('Xóa ảnh mặt bằng?') && updateProject((p) => (p.planImage = undefined), { action: 'Xóa ảnh mặt bằng' })
                }
              >
                Xóa ảnh
              </button>
            )}
          </div>
        </div>
        {project.planImage ? (
          <>
            <p className="muted small-text">
              {placing
                ? `Bấm lên ảnh để đặt vị trí ${project.instruments.find((i) => i.id === placing)?.code}.`
                : 'Chọn “Đặt vị trí” ở bảng trên rồi bấm lên ảnh.'}
            </p>
            <SitePlan
              image={project.planImage}
              sums={sums}
              selectedId={placing ?? undefined}
              onPick={
                placing
                  ? (x, y) => {
                      updateProject((p) => {
                        p.instruments = p.instruments.map((i) => (i.id === placing ? { ...i, planPos: { x, y } } : i));
                      });
                      setPlacing(null);
                    }
                  : undefined
              }
            />
          </>
        ) : (
          <p className="muted">Tải ảnh mặt bằng (PNG/JPG, chụp từ bản vẽ) để xem điểm đo tô màu theo mức cảnh báo trên trang Tổng quan.</p>
        )}
      </section>

      {edit && (
        <InstrumentForm
          inst={edit}
          hasReadings={project.readings.some((r) => r.instrumentId === edit.id)}
          codes={project.instruments.filter((x) => x.id !== edit.id).map((x) => x.code)}
          onClose={() => setEdit(null)}
          onSave={saveInst}
        />
      )}
      {importing && (
        <ImportModal
          existing={project.instruments.map((i) => i.code)}
          onClose={() => setImporting(false)}
          onSave={(items) => {
            updateProject((p) => p.instruments.push(...items), { action: 'Nhập danh sách điểm đo', detail: `${items.length} điểm` });
            setImporting(false);
          }}
        />
      )}
    </div>
  );
}

function paramsText(i: Instrument): string {
  if (i.type === 'INC' && i.inc) return `Sâu ${fmtNum(i.inc.depth, 1)} m · bước ${fmtNum(i.inc.interval, 2)} m · k=${i.inc.probeConstant}`;
  if (i.type === 'PZ' && i.pz)
    return i.pz.mode === 'vw'
      ? `Dây rung · đầu đo ${fmtNum(i.pz.tipElevation, 2)} m · G=${i.pz.G} · R0=${i.pz.R0}`
      : `Ống hở · miệng ${fmtNum(i.topElevation, 2)} m`;
  if (i.type === 'SM') return i.sm?.distanceToEdge !== undefined ? `Cách mép hố ${fmtNum(i.sm.distanceToEdge, 1)} m` : '';
  return '';
}

function blank(type: InstrumentType): Instrument {
  return {
    id: uid(),
    code: '',
    type,
    status: 'active',
    inc: { depth: 30, interval: 0.5, probeConstant: 25000 },
    pz: { mode: 'vw', tipElevation: 0, G: 0, K: 0, R0: 0, T0: 25 },
    sm: {},
  };
}

function InstrumentForm({
  inst,
  codes,
  hasReadings,
  onClose,
  onSave,
}: {
  inst: Instrument;
  codes: string[];
  hasReadings: boolean;
  onClose: () => void;
  onSave: (i: Instrument) => void;
}) {
  const [f, setF] = useState<Instrument>({ ...blank(inst.type), ...inst });
  const [nums, setNums] = useState<Record<string, string>>(() => ({
    x: str(inst.x),
    y: str(inst.y),
    top: str(inst.topElevation),
    depth: str(inst.inc?.depth ?? 30),
    interval: str(inst.inc?.interval ?? 0.5),
    k: str(inst.inc?.probeConstant ?? 25000),
    tip: str(inst.pz?.tipElevation),
    G: str(inst.pz?.G),
    K: str(inst.pz?.K),
    R0: str(inst.pz?.R0),
    T0: str(inst.pz?.T0 ?? 25),
    dist: str(inst.sm?.distanceToEdge),
  }));
  const n = (k: string) => parseNum(nums[k]);
  const setN = (k: string) => (e: ChangeEvent<HTMLInputElement>) => setNums((s) => ({ ...s, [k]: e.target.value }));
  const dup = codes.some((c) => c.trim().toLowerCase() === f.code.trim().toLowerCase());
  const valid =
    f.code.trim() !== '' &&
    !dup &&
    (f.type !== 'INC' || ((n('depth') ?? 0) > 0 && (n('interval') ?? 0) > 0 && (n('k') ?? 0) > 0)) &&
    (f.type !== 'PZ' || f.pz?.mode === 'standpipe' || (n('G') !== undefined && n('R0') !== undefined && n('tip') !== undefined)) &&
    (f.type !== 'PZ' || f.pz?.mode === 'vw' || n('top') !== undefined);

  const submit = () => {
    const out: Instrument = {
      id: f.id,
      code: f.code.trim(),
      type: f.type,
      group: f.group?.trim() || undefined,
      status: f.status,
      installDate: f.installDate || undefined,
      x: n('x'),
      y: n('y'),
      topElevation: n('top'),
      planPos: f.planPos,
    };
    if (f.type === 'INC') out.inc = { depth: n('depth')!, interval: n('interval')!, probeConstant: n('k')! };
    if (f.type === 'PZ')
      out.pz = { mode: f.pz!.mode, tipElevation: n('tip') ?? 0, G: n('G') ?? 0, K: n('K') ?? 0, R0: n('R0') ?? 0, T0: n('T0') ?? 25 };
    if (f.type === 'SM') out.sm = { distanceToEdge: n('dist') };
    onSave(out);
  };

  return (
    <Modal title={inst.code ? `Sửa ${inst.code}` : 'Thêm điểm đo'} onClose={onClose} wide>
      <div className="form-grid">
        <Field label="Mã điểm" hint={dup ? 'Mã đã tồn tại' : undefined}>
          <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="VD: IN-01" autoFocus />
        </Field>
        <Field label="Loại thiết bị" hint={hasReadings ? 'Điểm đã có số liệu nên không đổi được loại' : undefined}>
          <select value={f.type} disabled={hasReadings} onChange={(e) => setF({ ...f, type: e.target.value as InstrumentType })}>
            {(['INC', 'PZ', 'SM'] as const).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nhóm / vị trí" hint="Dùng để gán ngưỡng chung, VD: Tường vây Bắc, Nhà dân">
          <input value={f.group ?? ''} onChange={(e) => setF({ ...f, group: e.target.value })} />
        </Field>
        <Field label="Trạng thái">
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as InstrumentStatus })}>
            {(['active', 'broken', 'stopped'] as const).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tọa độ X (m)">
          <input value={nums.x} onChange={setN('x')} inputMode="decimal" />
        </Field>
        <Field label="Tọa độ Y (m)">
          <input value={nums.y} onChange={setN('y')} inputMode="decimal" />
        </Field>
        <Field label={f.type === 'SM' ? 'Cao độ mốc ban đầu (m)' : 'Cao độ miệng ống (m)'}>
          <input value={nums.top} onChange={setN('top')} inputMode="decimal" />
        </Field>
        <Field label="Ngày lắp đặt">
          <input type="date" value={f.installDate ?? ''} onChange={(e) => setF({ ...f, installDate: e.target.value })} />
        </Field>
      </div>
      {f.type === 'INC' && (
        <fieldset>
          <legend>Thông số inclinometer</legend>
          <div className="form-grid">
            <Field label="Chiều sâu ống (m)">
              <input value={nums.depth} onChange={setN('depth')} inputMode="decimal" />
            </Field>
            <Field label="Bước đọc L (m)">
              <input value={nums.interval} onChange={setN('interval')} inputMode="decimal" />
            </Field>
            <Field label="Hằng số đầu đo k" hint="Số đọc = k·sinθ. Phổ biến: 25000 (đầu đo hệ mét, bước 0,5 m), 20000 (hệ Anh, bước 2 ft)">
              <input value={nums.k} onChange={setN('k')} inputMode="decimal" />
            </Field>
          </div>
          <p className="muted small-text">Trục A+ quy ước vuông góc tường vây, hướng vào hố đào. Đáy ống coi như cố định.</p>
        </fieldset>
      )}
      {f.type === 'PZ' && (
        <fieldset>
          <legend>Thông số piezometer</legend>
          <div className="form-grid">
            <Field label="Kiểu">
              <select value={f.pz!.mode} onChange={(e) => setF({ ...f, pz: { ...f.pz!, mode: e.target.value as 'vw' | 'standpipe' } })}>
                <option value="vw">Dây rung (nhập số đọc digit)</option>
                <option value="standpipe">Ống đo mực nước hở (nhập độ sâu MN)</option>
              </select>
            </Field>
            {f.pz!.mode === 'vw' && (
              <>
                <Field label="Cao độ đầu đo (m)">
                  <input value={nums.tip} onChange={setN('tip')} inputMode="decimal" />
                </Field>
                <Field label="G (kPa/digit)">
                  <input value={nums.G} onChange={setN('G')} inputMode="decimal" />
                </Field>
                <Field label="K nhiệt độ (kPa/°C)">
                  <input value={nums.K} onChange={setN('K')} inputMode="decimal" />
                </Field>
                <Field label="Số đọc zero R0">
                  <input value={nums.R0} onChange={setN('R0')} inputMode="decimal" />
                </Field>
                <Field label="Nhiệt độ zero T0 (°C)">
                  <input value={nums.T0} onChange={setN('T0')} inputMode="decimal" />
                </Field>
              </>
            )}
          </div>
          <p className="muted small-text">P = G·(R0 − R1) + K·(T1 − T0); cao độ mực nước = cao độ đầu đo + P / 9,81.</p>
        </fieldset>
      )}
      {f.type === 'SM' && (
        <fieldset>
          <legend>Thông số mốc lún</legend>
          <div className="form-grid">
            <Field label="Khoảng cách tới mép hố đào (m)" hint="Tùy chọn — để vẽ biểu đồ lún theo khoảng cách">
              <input value={nums.dist} onChange={setN('dist')} inputMode="decimal" />
            </Field>
          </div>
        </fieldset>
      )}
      <div className="actions">
        <button className="btn" onClick={onClose}>
          Hủy
        </button>
        <button className="btn primary" disabled={!valid} onClick={submit}>
          Lưu
        </button>
      </div>
    </Modal>
  );
}

function str(v: number | undefined) {
  return v === undefined ? '' : String(v);
}

function ImportModal({ existing, onClose, onSave }: { existing: string[]; onClose: () => void; onSave: (items: Instrument[]) => void }) {
  const [text, setText] = useState('');
  const parsed = text.trim() ? parseInstruments(text, existing) : null;
  return (
    <Modal title="Nhập danh sách điểm đo" onClose={onClose} wide>
      <p className="muted small-text">
        Dán bảng từ Excel (có dòng tiêu đề) hoặc chọn file CSV. Cột bắt buộc: Mã, Loại (INC / PZ / SM). Các cột khác tùy chọn.
      </p>
      <textarea className="mono" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={TEMPLATE} />
      <div className="form-row">
        <label className="btn ghost file-btn">
          Chọn file…
          <input
            type="file"
            accept=".csv,.txt,.tsv"
            hidden
            onChange={async (e) => e.target.files?.[0] && setText(await readFileText(e.target.files[0]))}
          />
        </label>
        <button className="btn ghost" onClick={() => setText(TEMPLATE)}>
          Dùng mẫu
        </button>
      </div>
      {parsed && (
        <ul className="checks">
          <li className={parsed.items.length ? 'ok' : 'bad'}>
            {parsed.items.length} điểm đo hợp lệ: {parsed.items.map((i) => i.code).join(', ')}
          </li>
          {parsed.warnings.map((w, i) => (
            <li key={i} className="warn">
              {w}
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <button className="btn" onClick={onClose}>
          Hủy
        </button>
        <button className="btn primary" disabled={!parsed?.items.length} onClick={() => onSave(parsed!.items)}>
          Thêm {parsed?.items.length ?? 0} điểm
        </button>
      </div>
    </Modal>
  );
}
