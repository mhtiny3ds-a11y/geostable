import type { Project, Threshold } from './types';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Thời điểm hiện tại dạng 'YYYY-MM-DDTHH:mm' */
export function nowLocal(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function todayLocal(d = new Date()): string {
  return nowLocal(d).slice(0, 10);
}

export function addDays(date: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)!;
  const d = new Date(+m[1], +m[2] - 1, +m[3] + n);
  return todayLocal(d);
}

/** dd/mm/yyyy */
export function fmtDate(t: string | undefined): string {
  if (!t) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : t;
}

/** dd/mm/yyyy HH:mm */
export function fmtDateTime(t: string | undefined): string {
  if (!t) return '';
  const time = /T(\d{2}:\d{2})/.exec(t);
  return fmtDate(t) + (time ? ' ' + time[1] : '');
}

/** Số thập phân dấu phẩy kiểu Việt Nam */
export function fmtNum(v: number | null | undefined, digits = 1, signed = false): string {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  const s = Math.abs(v).toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (v < 0 && Number(Math.abs(v).toFixed(digits)) !== 0) return '−' + s;
  if (signed && v > 0 && Number(v.toFixed(digits)) !== 0) return '+' + s;
  return s;
}

/** Số đọc thô: không nhóm hàng nghìn, dấu phẩy thập phân */
export function fmtRaw(v: number | null | undefined): string {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  return String(v).replace('.', ',').replace('-', '−');
}

/** Đọc số chấp nhận cả dấu phẩy thập phân */
export function parseNum(s: string | number | undefined | null): number | undefined {
  if (s === undefined || s === null) return undefined;
  if (typeof s === 'number') return isFinite(s) ? s : undefined;
  let t = s.trim().replace(/\s/g, '').replace(/−/g, '-');
  if (t === '') return undefined;
  // "1.234,5" -> 1234.5 ; "12,5" -> 12.5
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (t.includes(',')) t = t.replace(',', '.');
  const v = Number(t);
  return isFinite(v) ? v : undefined;
}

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

/** Bỏ dấu tiếng Việt, chữ thường — để so khớp tiêu đề cột */
export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9+\-]/g, '');
}

/** Tên file an toàn: bỏ dấu tiếng Việt, chỉ giữ chữ, số, gạch */
export function safeFileName(s: string, max = 40): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, max);
}
