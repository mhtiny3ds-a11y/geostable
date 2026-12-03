import { useEffect, useMemo, useState } from 'react';
import { summarizeAll } from '../core/calc';
import { buildSampleProject } from '../core/sample';
import type { AppState, Project } from '../core/types';
import { fmtDateTime, newProject } from '../core/util';
import { ChartsPage } from './components/ChartsPage';
import { Dashboard } from './components/Dashboard';
import { DataEntry } from './components/DataEntry';
import { InstrumentsPage } from './components/InstrumentsPage';
import { ProjectSettings } from './components/ProjectSettings';
import { ReportsPage } from './components/ReportsPage';
import { ThresholdsPage } from './components/ThresholdsPage';
import { LevelBadge, readFileText } from './components/ui';
import { useAppState, type ProjectMutator } from './store';

export interface PageProps {
  project: Project;
  userName: string;
  updateProject: (fn: ProjectMutator, audit?: { action: string; detail?: string }) => void;
  go: (page: Page) => void;
}

export type Page = 'dashboard' | 'entry' | 'charts' | 'instruments' | 'thresholds' | 'reports' | 'settings';

const NAV: { id: Page; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: '◉' },
  { id: 'entry', label: 'Nhập số liệu', icon: '✎' },
  { id: 'charts', label: 'Biểu đồ', icon: '∿' },
  { id: 'reports', label: 'Báo cáo', icon: '▤' },
  { id: 'instruments', label: 'Điểm đo', icon: '⌖' },
  { id: 'thresholds', label: 'Ngưỡng cảnh báo', icon: '⚠' },
  { id: 'settings', label: 'Dự án & sao lưu', icon: '⚙' },
];

function readHash(): { projectId?: string; page: Page } {
  const [, id, page] = /^#\/?([^/]*)\/?([a-z]*)/.exec(location.hash) ?? [];
  return { projectId: id || undefined, page: (NAV.some((n) => n.id === page) ? page : 'dashboard') as Page };
}

export function App() {
  const { state, update, updateProject, saveError } = useAppState();
  const [route, setRoute] = useState(readHash());

  useEffect(() => {
    const h = () => setRoute(readHash());
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);

  // ?demo=1 từ trang giới thiệu: tạo dự án mẫu nếu chưa có
  useEffect(() => {
    if (!state) return;
    const url = new URL(location.href);
    if (url.searchParams.get('demo') === '1') {
      url.searchParams.delete('demo');
      history.replaceState(null, '', url.pathname + url.hash);
      const existing = state.projects.find((p) => p.name.includes('(dữ liệu mẫu)'));
      if (existing) navigate(existing.id, 'dashboard');
      else {
        const p = buildSampleProject();
        update((s) => ({ ...s, projects: [...s.projects, p] }));
        navigate(p.id, 'dashboard');
      }
    }
  }, [state === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const navigate = (projectId?: string, page: Page = 'dashboard') => {
    location.hash = projectId ? `#/${projectId}/${page}` : '#/';
  };

  if (!state) return <div className="loading">Đang tải dữ liệu…</div>;

  const project = state.projects.find((p) => p.id === route.projectId);

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo /> GeoStable
        </a>
        {project && (
          <select className="project-switch" value={project.id} onChange={(e) => navigate(e.target.value, route.page)} aria-label="Chọn dự án">
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <div className="topbar-right">
          {saveError && <span className="save-error" title={saveError}>Lỗi lưu dữ liệu</span>}
          <label className="user-field">
            Người dùng
            <input
              value={state.userName}
              placeholder="Họ tên kỹ sư"
              onChange={(e) => update((s) => ({ ...s, userName: e.target.value }))}
            />
          </label>
          <a className="link-quiet" href="../">
            Trang giới thiệu
          </a>
        </div>
      </header>
      {project ? (
        <div className="workspace">
          <nav className="sidenav">
            {NAV.map((n) => (
              <a key={n.id} href={`#/${project.id}/${n.id}`} className={route.page === n.id ? 'active' : ''}>
                <span className="nav-icon" aria-hidden>
                  {n.icon}
                </span>
                {n.label}
              </a>
            ))}
            <div className="sidenav-foot">Dữ liệu lưu trên trình duyệt của máy này. Sao lưu định kỳ ở mục “Dự án & sao lưu”.</div>
          </nav>
          <main className="content">
            <ProjectPage
              key={project.id + route.page}
              page={route.page}
              props={{
                project,
                userName: state.userName,
                updateProject: (fn, audit) => updateProject(project.id, fn, audit),
                go: (page) => navigate(project.id, page),
              }}
              onDelete={() => {
                update((s) => ({ ...s, projects: s.projects.filter((p) => p.id !== project.id) }));
                navigate();
              }}
            />
          </main>
        </div>
      ) : (
        <Home state={state} update={update} open={(id) => navigate(id)} />
      )}
    </div>
  );
}

function ProjectPage({ page, props, onDelete }: { page: Page; props: PageProps; onDelete: () => void }) {
  switch (page) {
    case 'entry':
      return <DataEntry {...props} />;
    case 'charts':
      return <ChartsPage {...props} />;
    case 'instruments':
      return <InstrumentsPage {...props} />;
    case 'thresholds':
      return <ThresholdsPage {...props} />;
    case 'reports':
      return <ReportsPage {...props} />;
    case 'settings':
      return <ProjectSettings {...props} onDelete={onDelete} />;
    default:
      return <Dashboard {...props} />;
  }
}

function Home({ state, update, open }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; open: (id: string) => void }) {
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
      const data = JSON.parse(await readFileText(f));
      const list: Project[] = Array.isArray(data?.projects) ? data.projects : data?.id && data?.instruments ? [data] : [];
      if (!list.length) throw new Error('File không phải bản sao lưu GeoStable.');
      update((s) => {
        const ids = new Set(s.projects.map((p) => p.id));
        const add = list.filter((p) => !ids.has(p.id));
        return { ...s, projects: [...s.projects, ...add] };
      });
      setMsg(`Đã nhập ${list.length} dự án (bỏ qua dự án trùng mã).`);
    } catch (e) {
      setMsg('Không nhập được: ' + (e as Error).message);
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên công trình" onKeyDown={(e) => e.key === 'Enter' && create()} />
          <button className="btn primary" onClick={create}>
            Tạo dự án
          </button>
          <div className="divider">hoặc</div>
          <button className="btn" onClick={sample}>
            Mở dự án mẫu (30 ngày số liệu)
          </button>
          <label className="btn ghost file-btn">
            Nhập từ bản sao lưu (.json)
            <input type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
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

export function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
      <rect x="2" y="2" width="28" height="28" rx="7" fill="#0f2a3d" />
      <path d="M9 7v18M9 25h15" stroke="#f2b53a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M13 9c3 3 3 7 1 10s-1 4 1 5" stroke="#7fd1c7" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
