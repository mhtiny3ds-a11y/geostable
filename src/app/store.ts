// Lưu trạng thái trong IndexedDB của trình duyệt (dữ liệu nằm trên máy người dùng)
import { del, get, set } from 'idb-keyval';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppState, Project } from '../core/types';
import { nowLocal } from '../core/util';

const KEY = 'geostable:v1';

const empty: AppState = { version: 1, projects: [], userName: '' };

export async function loadState(): Promise<AppState> {
  try {
    const s = (await get(KEY)) as AppState | undefined;
    if (s && s.version === 1) return { ...empty, ...s };
  } catch (e) {
    console.error('Không đọc được dữ liệu cục bộ', e);
  }
  return empty;
}

export async function saveReportFile(reportId: string, blob: Blob) {
  await set(`report:${reportId}`, blob);
}
export async function loadReportFile(reportId: string): Promise<Blob | undefined> {
  return (await get(`report:${reportId}`)) as Blob | undefined;
}
export async function deleteReportFile(reportId: string) {
  await del(`report:${reportId}`);
}

/** Bản sao nông của dự án: các mảng được sao chép để có thể push/replace an toàn */
export function cloneProject(p: Project): Project {
  return {
    ...p,
    stages: [...p.stages],
    instruments: [...p.instruments],
    readings: [...p.readings],
    thresholds: [...p.thresholds],
    acks: [...p.acks],
    reports: [...p.reports],
    audit: [...p.audit],
  };
}

export type ProjectMutator = (p: Project) => void;

export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<AppState | null>(null);

  useEffect(() => {
    loadState().then((s) => {
      latest.current = s;
      setState(s);
    });
  }, []);

  const persist = useCallback((s: AppState) => {
    latest.current = s;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      set(KEY, s)
        .then(() => setSaveError(null))
        .catch((e) => setSaveError(String(e?.message ?? e)));
    }, 300);
  }, []);

  // Lưu ngay khi đóng tab
  useEffect(() => {
    const flush = () => {
      if (latest.current) void set(KEY, latest.current);
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  const update = useCallback(
    (fn: (s: AppState) => AppState) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = fn(prev);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const updateProject = useCallback(
    (id: string, fn: ProjectMutator, audit?: { action: string; detail?: string }) => {
      update((s) => ({
        ...s,
        projects: s.projects.map((p) => {
          if (p.id !== id) return p;
          const c = cloneProject(p);
          fn(c);
          c.updatedAt = nowLocal();
          if (audit) c.audit.push({ at: c.updatedAt, by: s.userName || undefined, ...audit });
          return c;
        }),
      }));
    },
    [update],
  );

  return { state, update, updateProject, saveError };
}
