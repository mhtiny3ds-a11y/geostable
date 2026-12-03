// Dữ liệu báo cáo ngày/tuần và xuất Word (.docx)
import { instrumentSeries, parseLocal, periodStats, summarizeAll, type InstrumentSummary } from './calc';
import { autoComments } from './comments';
import type { InstrumentType, Level, Project, ReportKind } from './types';
import { QUANTITY_OF } from './types';
import { addDays, fmtDate, fmtDateTime, fmtNum } from './util';

export interface ReportRow {
  code: string;
  type: InstrumentType;
  group: string;
  time: string;
  value: string;
  extra: string;
  delta: string;
  rate: string;
  allowed: string;
  level: Level;
  week?: { max: string; min: string; change: string; avgRate: string };
}

export interface ReportData {
  projectName: string;
  kind: ReportKind;
  date: string;
  from: string;
  to: string;
  stage?: string;
  rows: ReportRow[];
  counts: [number, number, number, number];
  autoComments: string;
}

export function reportPeriod(kind: ReportKind, date: string) {
  return { from: kind === 'weekly' ? addDays(date, -6) : date, to: date };
}

export function reportSummaries(project: Project, date: string): InstrumentSummary[] {
  return summarizeAll(project, `${date}T23:59`);
}

export function buildReportData(project: Project, kind: ReportKind, date: string): ReportData {
  const { from, to } = reportPeriod(kind, date);
  const sums = reportSummaries(project, date);
  const rows: ReportRow[] = [];
  const counts: [number, number, number, number] = [0, 0, 0, 0];
  for (const s of sums) {
    if (!s.latest) continue;
    const q = QUANTITY_OF[s.inst.type];
    const d = q === 'level' ? 2 : 1;
    counts[s.assessment.level]++;
    const row: ReportRow = {
      code: s.inst.code,
      type: s.inst.type,
      group: s.inst.group ?? '',
      time: fmtDateTime(s.latest.time),
      value: fmtNum(s.latest.metric, d, q === 'level'),
      extra:
        s.inst.type === 'INC'
          ? `tại ${fmtNum(s.latest.maxDepth, 1)} m`
          : s.inst.type === 'PZ'
            ? `MN ${fmtNum(s.latest.level, 2)} m`
            : '',
      delta: fmtNum(s.delta, d, true),
      rate: s.rate === null ? '—' : fmtNum(s.rate, d + 1),
      allowed: s.threshold ? `${fmtNum(s.threshold.allowed, d)}${s.threshold.rate ? ` / ${fmtNum(s.threshold.rate, d)}/ng` : ''}` : '—',
      level: s.assessment.level,
    };
    if (kind === 'weekly') {
      const st = periodStats(instrumentSeries(project, s.inst), from, `${to}T23:59`);
      if (st)
        row.week = {
          max: fmtNum(st.max, d),
          min: fmtNum(st.min, d),
          change: fmtNum(st.change, d, true),
          avgRate: st.avgRate === null ? '—' : fmtNum(st.avgRate, d + 1, true),
        };
    }
    rows.push(row);
  }
  const t = parseLocal(date);
  const stage = [...project.stages].filter((s) => parseLocal(s.date) <= t).sort((a, b) => parseLocal(b.date) - parseLocal(a.date))[0];
  return {
    projectName: project.name,
    kind,
    date,
    from,
    to,
    stage: stage?.name,
    rows,
    counts,
    autoComments: autoComments(sums.filter((s) => s.latest)),
  };
}

export function nextReportNumber(project: Project, kind: ReportKind, date: string): string {
  const prefix = kind === 'daily' ? 'BCN' : 'BCT';
  const n = project.reports.filter((r) => r.kind === kind && r.status === 'published').length + 1;
  return `${prefix}-${String(n).padStart(3, '0')}/${date.slice(0, 4)}`;
}

export interface ChartImage {
  title: string;
  png: Uint8Array;
  width: number;
  height: number;
}

export function reportTitle(kind: ReportKind, data: Pick<ReportData, 'from' | 'to' | 'date'>): string {
  return kind === 'daily' ? `BÁO CÁO QUAN TRẮC NGÀY ${fmtDate(data.date)}` : `BÁO CÁO QUAN TRẮC TUẦN ${fmtDate(data.from)} – ${fmtDate(data.to)}`;
}

