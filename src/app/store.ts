// Lưu trạng thái trong IndexedDB của trình duyệt (dữ liệu nằm trên máy người dùng)
import { useCallback, useEffect, useRef, useState } from 'react';
import { del, get, set } from 'idb-keyval';
import { AUDIT_LIMIT, normalizeState } from '@/core/project';
import type { AppState, Project } from '@/core/types';
import { nowLocal } from '@/core/util';

const STATE_KEY = 'geostable:v1';
const reportFileKey = (reportId: string) => `report:${reportId}`;
const reportChartsKey = (reportId: string) => `reportcharts:${reportId}`;
const SAVE_DELAY_MS = 300;

export async function loadState(): Promise<AppState> {
  try {
    return normalizeState(await get(STATE_KEY));
  } catch (e) {
    console.error('Không đọc được dữ liệu cục bộ', e);
    return normalizeState(undefined);
  }
}

// ----- File báo cáo đã phát hành (lưu riêng để trạng thái chính gọn nhẹ) -----

export interface StoredChart {
  title: string;
  dataUrl: string;
  width: number;
  height: number;
}

export const saveReportFile = (reportId: string, blob: Blob) => set(reportFileKey(reportId), blob);
export const loadReportFile = (reportId: string) => get<Blob>(reportFileKey(reportId));
export const saveReportCharts = (reportId: string, charts: StoredChart[]) => set(reportChartsKey(reportId), charts);
export const loadReportCharts = async (reportId: string) => (await get<StoredChart[]>(reportChartsKey(reportId))) ?? [];
export const deleteReportFiles = (reportId: string) => Promise.all([del(reportFileKey(reportId)), del(reportChartsKey(reportId))]);

// ----- Trạng thái ứng dụng -----

/** Bản sao nông của dự án: các mảng được sao chép để có thể push/gán lại an toàn */
function cloneProject(p: Project): Project {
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
export interface AuditInfo {
  action: string;
  detail?: string;
}

export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<AppState | null>(null);

  useEffect(() => {
    let alive = true;
    void loadState().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const s = pending.current;
    if (!s) return;
    pending.current = null;
    set(STATE_KEY, s)
      .then(() => setSaveError(null))
      .catch((e: unknown) => setSaveError(e instanceof Error ? e.message : String(e)));
  }, []);

  // Ghi ngay khi rời trang (Safari không luôn phát beforeunload nên dùng pagehide/visibilitychange)
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [flush]);

  const update = useCallback(
    (fn: (s: AppState) => AppState) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = fn(prev);
        pending.current = next;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
        return next;
      });
    },
    [flush],
  );

  const updateProject = useCallback(
    (id: string, fn: ProjectMutator, audit?: AuditInfo) => {
      update((s) => ({
        ...s,
        projects: s.projects.map((p) => {
          if (p.id !== id) return p;
          const c = cloneProject(p);
          fn(c);
          c.updatedAt = nowLocal();
          if (audit) c.audit = [...c.audit, { at: c.updatedAt, by: s.userName || undefined, ...audit }].slice(-AUDIT_LIMIT);
          return c;
        }),
      }));
    },
    [update],
  );

  return { state, update, updateProject, saveError };
}
