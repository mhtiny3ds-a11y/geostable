// Điều hướng bằng hash: #/<mã dự án>/<trang>
import type { AuditInfo, ProjectMutator } from '@/app/store';
import type { Project } from '@/core/types';

export const PAGES = ['dashboard', 'entry', 'charts', 'reports', 'instruments', 'thresholds', 'settings'] as const;
export type Page = (typeof PAGES)[number];

export const NAV: { id: Page; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: '◉' },
  { id: 'entry', label: 'Nhập số liệu', icon: '✎' },
  { id: 'charts', label: 'Biểu đồ', icon: '∿' },
  { id: 'reports', label: 'Báo cáo', icon: '▤' },
  { id: 'instruments', label: 'Điểm đo', icon: '⌖' },
  { id: 'thresholds', label: 'Ngưỡng cảnh báo', icon: '⚠' },
  { id: 'settings', label: 'Dự án & sao lưu', icon: '⚙' },
];

/** Thuộc tính chung của mọi trang trong một dự án */
export interface PageProps {
  project: Project;
  userName: string;
  updateProject: (fn: ProjectMutator, audit?: AuditInfo) => void;
  go: (page: Page) => void;
}

export interface Route {
  projectId?: string;
  page: Page;
}

const isPage = (s: string): s is Page => (PAGES as readonly string[]).includes(s);

export function parseHash(hash: string): Route {
  const [, id = '', page = ''] = /^#\/?([^/]*)\/?([a-z]*)/.exec(hash) ?? [];
  return { projectId: id || undefined, page: isPage(page) ? page : 'dashboard' };
}

export const projectHref = (projectId: string, page: Page = 'dashboard') => `#/${projectId}/${page}`;

export function navigate(projectId?: string, page: Page = 'dashboard') {
  location.hash = projectId ? projectHref(projectId, page) : '#/';
}
