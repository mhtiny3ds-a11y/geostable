import { useMemo, useState } from 'react';
import { LevelBadge } from '@/app/components/ui';
import { readFileText } from '@/app/lib/files';
import { summarizeAll } from '@/core/calc';
import { newProject, parseBackup } from '@/core/project';
import { buildSampleProject } from '@/core/sample';
import type { AppState, Project } from '@/core/types';
import { fmtDateTime } from '@/core/util';

export function HomePage({
  state,
  update,
  open,
}: {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  open: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const create = () => {
    const p = newProject(name.trim() || 'Dự án mới');
    update((s) => ({ ...s, projects: [...s.projects, p] }));
    setName('');
    open(p.id);
  };
  const sample = () => {
    const p = buildSampleProject();
    update((s) => ({ ...s, projects: [...s.projects, p] }));
    open(p.id);
  };
  const importBackup = async (f: File) => {
    try {
      const list = parseBackup(JSON.parse(await readFileText(f)));
      if (!list.length) throw new Error('File không phải bản sao lưu GeoStable.');
      const ids = new Set(state.projects.map((p) => p.id));
      const fresh = list.filter((p) => !ids.has(p.id));
      update((s) => ({ ...s, projects: [...s.projects, ...fresh] }));
      const skipped = list.length - fresh.length;
      setMsg(`Đã nhập ${fresh.length} dự án` + (skipped ? `, bỏ qua ${skipped} dự án đã có.` : '.'));
    } catch (e) {
      setMsg('Không nhập được: ' + (e instanceof SyntaxError ? 'file không đúng định dạng JSON.' : (e as Error).message));
    }
  };
  return (
    <div className="home">
      <section className="home-hero">
        <h1>Dự án quan trắc</h1>
        <p>Chọn dự án để nhập số liệu, xem cảnh báo và xuất báo cáo ngày/tuần.</p>
      </section>
      <div className="home-grid">
        {state.projects.map((p) => (
          <ProjectCard key={p.id} project={p} onOpen={() => open(p.id)} />
        ))}
        <div className="card new-card">
          <h3>Tạo dự án mới</h3>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên công trình"
            onKeyDown={(e) => e.key === 'Enter' && create()}
          />
          <button className="btn primary" onClick={create}>
            Tạo dự án
          </button>
          <div className="divider">hoặc</div>
          <button className="btn" onClick={sample}>
            Mở dự án mẫu (30 ngày số liệu)
          </button>
          <label className="btn ghost file-btn">
            Nhập từ bản sao lưu (.json)
            <input
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])}
            />
          </label>
          {msg && <p className="note">{msg}</p>}
        </div>
      </div>
    </div>
  );
}

function ProjectCard({ project, onOpen }: { project: Project; onOpen: () => void }) {
  const counts = useMemo(() => {
    const c = [0, 0, 0, 0];
    for (const s of summarizeAll(project)) if (s.latest) c[s.assessment.level]++;
    return c;
  }, [project]);
  const worst = counts[3] ? 3 : counts[2] ? 2 : counts[1] ? 1 : 0;
  return (
    <button className="card project-card" onClick={onOpen}>
      <div className="project-card-head">
        <h3>{project.name}</h3>
        <LevelBadge level={worst as 0 | 1 | 2 | 3} small />
      </div>
      <p className="muted">{project.location || 'Chưa có địa điểm'}</p>
      <div className="project-card-stats">
        <span>{project.instruments.length} điểm đo</span>
        <span>{project.readings.filter((r) => !r.deleted).length} lần đo</span>
        <span>Cập nhật {fmtDateTime(project.updatedAt)}</span>
      </div>
    </button>
  );
}
