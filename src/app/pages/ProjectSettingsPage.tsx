import { useState } from 'react';
import { PageHead } from '@/app/components/PageHead';
import { Field } from '@/app/components/ui';
import { downloadBlob } from '@/app/lib/files';
import type { PageProps } from '@/app/routes';
import type { Project } from '@/core/types';
import { fmtDate, fmtDateTime, parseNum, safeFileName, todayLocal, uid } from '@/core/util';

type InfoKey = 'name' | 'code' | 'owner' | 'contractor' | 'monitoringContractor' | 'supervisor' | 'location' | 'alertEmails';

const INFO: { key: InfoKey; label: string; hint?: string }[] = [
  { key: 'name', label: 'Tên công trình' },
  { key: 'code', label: 'Mã dự án' },
  { key: 'owner', label: 'Chủ đầu tư' },
  { key: 'contractor', label: 'Nhà thầu thi công' },
  { key: 'monitoringContractor', label: 'Đơn vị quan trắc', hint: 'In ở đầu báo cáo' },
  { key: 'supervisor', label: 'Tư vấn giám sát' },
  { key: 'location', label: 'Địa điểm' },
  { key: 'alertEmails', label: 'Email nhận cảnh báo', hint: 'Phân cách bằng dấu phẩy — dùng cho nút “Soạn email cảnh báo”' },
];

export function ProjectSettingsPage({ project, updateProject, onDelete }: PageProps & { onDelete: () => void }) {
  const [info, setInfo] = useState<Record<InfoKey, string>>(
    () => Object.fromEntries(INFO.map((f) => [f.key, (project[f.key] as string | undefined) ?? ''])) as Record<InfoKey, string>,
  );
  const [depth, setDepth] = useState(project.excavationDepth?.toString() ?? '');
  const [tol, setTol] = useState(String(project.checksumTolerance));
  const [saved, setSaved] = useState(false);
  const [stage, setStage] = useState({ name: '', date: todayLocal(), bottom: '' });

  const saveInfo = () => {
    updateProject(
      (p) => {
        for (const f of INFO)
          (p as unknown as Record<string, string | undefined>)[f.key] =
            info[f.key].trim() || (f.key === 'name' ? p.name : f.key === 'alertEmails' ? '' : undefined);
        p.excavationDepth = parseNum(depth);
        p.checksumTolerance = parseNum(tol) ?? p.checksumTolerance;
      },
      { action: 'Sửa thông tin dự án' },
    );
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const exportJson = (p: Project) => {
    const blob = new Blob([JSON.stringify({ app: 'GeoStable', exportedAt: new Date().toISOString(), projects: [p] }, null, 1)], {
      type: 'application/json',
    });
    downloadBlob(blob, `GeoStable_${safeFileName(p.name)}_${todayLocal()}.json`);
  };

  const stages = [...project.stages].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="page">
      <PageHead title="Dự án & sao lưu" />
      <section className="card">
        <h3>Thông tin dự án</h3>
        <div className="form-grid">
          {INFO.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint}>
              <input value={info[f.key]} onChange={(e) => setInfo({ ...info, [f.key]: e.target.value })} />
            </Field>
          ))}
          <Field label="Chiều sâu hố đào (m)">
            <input value={depth} onChange={(e) => setDepth(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="Dung sai checksum inclinometer (số đọc)" hint="Cảnh báo khi A0+A180 lệch khỏi trung bình quá giá trị này">
            <input value={tol} onChange={(e) => setTol(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="Quy ước dấu độ lún">
            <select
              value={project.settlementPositiveDown ? 'down' : 'up'}
              onChange={(e) =>
                updateProject((p) => (p.settlementPositiveDown = e.target.value === 'down'), { action: 'Đổi quy ước dấu độ lún' })
              }
            >
              <option value="down">Lún mang dấu dương (+)</option>
              <option value="up">Lún mang dấu âm (−)</option>
            </select>
          </Field>
        </div>
        <div className="actions">
          {saved && <span className="note ok">Đã lưu</span>}
          <button className="btn primary" onClick={saveInfo}>
            Lưu thông tin
          </button>
        </div>
      </section>

      <section className="card">
        <h3>Giai đoạn thi công</h3>
        <p className="muted small-text">Mốc thi công hiện trên trục thời gian của biểu đồ và trong báo cáo.</p>
        <table className="grid">
          <thead>
            <tr>
              <th>Từ ngày</th>
              <th>Giai đoạn</th>
              <th className="num">Cao độ đáy đào (m)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {stages.map((s) => (
              <tr key={s.id}>
                <td>{fmtDate(s.date)}</td>
                <td>{s.name}</td>
                <td className="num">{s.bottomElevation ?? ''}</td>
                <td className="row-actions">
                  <button
                    className="btn small ghost danger"
                    onClick={() =>
                      updateProject(
                        (p) => {
                          p.stages = p.stages.filter((x) => x.id !== s.id);
                        },
                        { action: 'Xóa giai đoạn', detail: s.name },
                      )
                    }
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
            <tr>
              <td>
                <input type="date" value={stage.date} onChange={(e) => setStage({ ...stage, date: e.target.value })} />
              </td>
              <td>
                <input
                  value={stage.name}
                  placeholder="VD: Đào đợt 2 đến −7,2 m"
                  onChange={(e) => setStage({ ...stage, name: e.target.value })}
                />
              </td>
              <td>
                <input
                  className="cell-input"
                  value={stage.bottom}
                  onChange={(e) => setStage({ ...stage, bottom: e.target.value })}
                  inputMode="decimal"
                />
              </td>
              <td>
                <button
                  className="btn small"
                  disabled={!stage.name.trim()}
                  onClick={() => {
                    updateProject(
                      (p) =>
                        p.stages.push({ id: uid(), name: stage.name.trim(), date: stage.date, bottomElevation: parseNum(stage.bottom) }),
                      {
                        action: 'Thêm giai đoạn',
                        detail: stage.name,
                      },
                    );
                    setStage({ name: '', date: stage.date, bottom: '' });
                  }}
                >
                  Thêm
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="card">
        <h3>Sao lưu dữ liệu</h3>
        <p>
          Dữ liệu được lưu trong trình duyệt trên máy này, không gửi lên máy chủ. Hãy tải bản sao lưu định kỳ (ví dụ cuối mỗi ngày) và lưu
          vào ổ chung của công ty. Bản sao lưu có thể nhập lại trên máy khác ở màn hình danh sách dự án.
        </p>
        <div className="actions left">
          <button className="btn primary" onClick={() => exportJson(project)}>
            Tải bản sao lưu dự án (.json)
          </button>
          <button
            className="btn ghost danger"
            onClick={() => {
              if (prompt(`Gõ tên dự án để xác nhận xóa vĩnh viễn:\n${project.name}`) === project.name) onDelete();
            }}
          >
            Xóa dự án
          </button>
        </div>
      </section>

      <section className="card">
        <h3>Nhật ký thay đổi</h3>
        <div className="table-wrap short">
          <table className="grid">
            <thead>
              <tr>
                <th>Thời điểm</th>
                <th>Người thực hiện</th>
                <th>Hành động</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {[...project.audit]
                .reverse()
                .slice(0, 300)
                .map((a, i) => (
                  <tr key={i}>
                    <td>{fmtDateTime(a.at)}</td>
                    <td>{a.by}</td>
                    <td>{a.action}</td>
                    <td className="small-text">{a.detail}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
