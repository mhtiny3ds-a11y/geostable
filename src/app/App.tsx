import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/app/components/Logo';
import { ChartsPage } from '@/app/pages/ChartsPage';
import { DashboardPage } from '@/app/pages/DashboardPage';
import { DataEntryPage } from '@/app/pages/DataEntryPage';
import { HomePage } from '@/app/pages/HomePage';
import { InstrumentsPage } from '@/app/pages/InstrumentsPage';
import { ProjectSettingsPage } from '@/app/pages/ProjectSettingsPage';
import { ReportsPage } from '@/app/pages/ReportsPage';
import { ThresholdsPage } from '@/app/pages/ThresholdsPage';
import { NAV, navigate, type Page, type PageProps, parseHash, projectHref } from '@/app/routes';
import { useAppState } from '@/app/store';
import { buildSampleProject, SAMPLE_MARK } from '@/core/sample';

export function App() {
  const { state, update, updateProject, saveError } = useAppState();
  const [route, setRoute] = useState(() => parseHash(location.hash));

  useEffect(() => {
    const h = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);

  // ?demo=1 từ trang giới thiệu: mở dự án mẫu, tạo mới nếu chưa có (chỉ xử lý một lần sau khi tải xong)
  const demoHandled = useRef(false);
  useEffect(() => {
    if (!state || demoHandled.current) return;
    demoHandled.current = true;
    const url = new URL(location.href);
    if (url.searchParams.get('demo') !== '1') return;
    url.searchParams.delete('demo');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    const existing = state.projects.find((p) => p.name.includes(SAMPLE_MARK));
    if (existing) return navigate(existing.id);
    const p = buildSampleProject();
    update((s) => ({ ...s, projects: [...s.projects, p] }));
    navigate(p.id);
  }, [state, update]);

  if (!state) return <div className="loading">Đang tải dữ liệu…</div>;

  const project = state.projects.find((p) => p.id === route.projectId);

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo /> GeoStable
        </a>
        {project && (
          <select
            className="project-switch"
            value={project.id}
            onChange={(e) => navigate(e.target.value, route.page)}
            aria-label="Chọn dự án"
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <div className="topbar-right">
          {saveError && (
            <span className="save-error" title={saveError}>
              Lỗi lưu dữ liệu
            </span>
          )}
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
              <a key={n.id} href={projectHref(project.id, n.id)} className={route.page === n.id ? 'active' : ''}>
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
        <HomePage state={state} update={update} open={(id) => navigate(id)} />
      )}
    </div>
  );
}

function ProjectPage({ page, props, onDelete }: { page: Page; props: PageProps; onDelete: () => void }) {
  switch (page) {
    case 'entry':
      return <DataEntryPage {...props} />;
    case 'charts':
      return <ChartsPage {...props} />;
    case 'instruments':
      return <InstrumentsPage {...props} />;
    case 'thresholds':
      return <ThresholdsPage {...props} />;
    case 'reports':
      return <ReportsPage {...props} />;
    case 'settings':
      return <ProjectSettingsPage {...props} onDelete={onDelete} />;
    default:
      return <DashboardPage {...props} />;
  }
}
