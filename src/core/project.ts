// Khởi tạo và chuẩn hóa dữ liệu dự án
import type { AppState, Instrument, Project, Reading, Threshold } from './types';
import { nowLocal, uid } from './util';

/** Giới hạn số dòng nhật ký giữ lại cho mỗi dự án */
export const AUDIT_LIMIT = 2000;

export function defaultThresholds(): Threshold[] {
  return [
    { id: uid(), scope: { kind: 'type', type: 'INC' }, allowed: 40, rate: 3, alertPct: 70, actionPct: 85 },
    { id: uid(), scope: { kind: 'type', type: 'PZ' }, allowed: 2, rate: 0.5, alertPct: 70, actionPct: 85 },
    { id: uid(), scope: { kind: 'type', type: 'SM' }, allowed: 30, rate: 3, alertPct: 70, actionPct: 85 },
  ];
}

export function newProject(name: string): Project {
  const t = nowLocal();
  return {
    id: uid(),
    name,
    settlementPositiveDown: true,
    checksumTolerance: 30,
    alertEmails: '',
    stages: [],
    instruments: [],
    readings: [],
    thresholds: defaultThresholds(),
    acks: [],
    reports: [],
    audit: [{ at: t, action: 'Tạo dự án', detail: name }],
    createdAt: t,
    updatedAt: t,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && isFinite(v) ? v : undefined);

/**
 * Đưa dữ liệu dự án (đọc từ bộ nhớ trình duyệt hoặc file sao lưu) về đúng cấu trúc hiện tại.
 * Trả về null nếu không phải dự án hợp lệ. Bỏ các điểm đo, lần đo thiếu trường bắt buộc.
 */
export function normalizeProject(raw: unknown): Project | null {
  if (!isObj(raw) || !str(raw.id) || !str(raw.name)) return null;
  const base = newProject(raw.name as string);
  const instruments = arr<Instrument>(raw.instruments).filter(
    (i) => isObj(i) && !!str(i.id) && !!str(i.code) && (i.type === 'INC' || i.type === 'PZ' || i.type === 'SM'),
  );
  const ids = new Set(instruments.map((i) => i.id));
  const typeOf = new Map(instruments.map((i) => [i.id, i.type]));
  const readings = arr<Reading>(raw.readings).filter((r) => {
    if (!isObj(r) || !str(r.id) || !str(r.time) || !ids.has(r.instrumentId)) return false;
    return typeOf.get(r.instrumentId) === 'INC' ? Array.isArray(r.rows) : num(r.value) !== undefined;
  });
  const thresholds = arr<Threshold>(raw.thresholds).filter(
    (t) =>
      isObj(t) &&
      !!str(t.id) &&
      isObj(t.scope) &&
      (num(t.allowed) ?? 0) > 0 &&
      (t.scope.kind !== 'instrument' || ids.has(t.scope.instrumentId)),
  );
  return {
    ...base,
    id: raw.id as string,
    code: str(raw.code),
    owner: str(raw.owner),
    contractor: str(raw.contractor),
    monitoringContractor: str(raw.monitoringContractor),
    supervisor: str(raw.supervisor),
    location: str(raw.location),
    excavationDepth: num(raw.excavationDepth),
    settlementPositiveDown: raw.settlementPositiveDown !== false,
    checksumTolerance: num(raw.checksumTolerance) ?? base.checksumTolerance,
    alertEmails: typeof raw.alertEmails === 'string' ? raw.alertEmails : '',
    stages: arr<Project['stages'][number]>(raw.stages).filter((s) => isObj(s) && !!str(s.id) && !!str(s.name) && !!str(s.date)),
    instruments: instruments.map((i) => ({ ...i, status: i.status === 'broken' || i.status === 'stopped' ? i.status : 'active' })),
    readings,
    thresholds,
    acks: arr<Project['acks'][number]>(raw.acks).filter((a) => isObj(a) && !!str(a.id)),
    reports: arr<Project['reports'][number]>(raw.reports).filter((r) => isObj(r) && !!str(r.id) && !!str(r.date)),
    audit: arr<Project['audit'][number]>(raw.audit)
      .filter((a) => isObj(a) && !!str(a.action))
      .slice(-AUDIT_LIMIT),
    planImage: typeof raw.planImage === 'string' && raw.planImage.startsWith('data:image/') ? raw.planImage : undefined,
    createdAt: str(raw.createdAt) ?? base.createdAt,
    updatedAt: str(raw.updatedAt) ?? base.updatedAt,
  };
}

/** Đọc nội dung file sao lưu: chấp nhận { projects: [...] } hoặc một dự án đơn lẻ */
export function parseBackup(json: unknown): Project[] {
  const list = isObj(json) && Array.isArray(json.projects) ? json.projects : [json];
  return list.map(normalizeProject).filter((p): p is Project => p !== null);
}

/** Chuẩn hóa trạng thái ứng dụng đọc từ bộ nhớ trình duyệt */
export function normalizeState(raw: unknown): AppState {
  if (!isObj(raw)) return { version: 1, projects: [], userName: '' };
  return {
    version: 1,
    projects: arr<unknown>(raw.projects)
      .map(normalizeProject)
      .filter((p): p is Project => p !== null),
    userName: typeof raw.userName === 'string' ? raw.userName : '',
  };
}
