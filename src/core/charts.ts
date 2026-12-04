// Cấu hình biểu đồ ECharts dùng chung cho màn hình và báo cáo
import type { EChartsOption } from 'echarts';
import { parseLocal, type InstrumentSummary, type ResultPoint } from './calc';
import type { Instrument, Project, Threshold } from './types';
import { fmtDate } from './util';

export const LEVEL_COLOR = ['#2f9e5b', '#d9a400', '#e8772e', '#d64545'] as const;
export const SERIES_COLORS = ['#2563eb', '#d64545', '#2f9e5b', '#9333ea', '#e8772e', '#0891b2', '#a16207', '#db2777', '#4b5563', '#65a30d'];

const FONT = "'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif";

const baseText = { fontFamily: FONT, color: '#334155' };

/** Chọn tối đa n lần đo rải đều, luôn có lần cuối */
export function pickReadings(series: ResultPoint[], n = 8): ResultPoint[] {
  const pts = series.slice(1);
  if (pts.length <= n) return pts;
  const out: ResultPoint[] = [];
  for (let i = 0; i < n; i++) out.push(pts[Math.round((i * (pts.length - 1)) / (n - 1))]);
  return [...new Set(out)];
}

export function incProfileOption(
  inst: Instrument,
  points: ResultPoint[],
  axis: 'A' | 'B' | 'R',
  threshold?: Threshold,
  opts: { forPrint?: boolean } = {},
): EChartsOption {
  const key = axis === 'A' ? 'a' : axis === 'B' ? 'b' : 'r';
  const series = points.map((p, i) => ({
    name: fmtDate(p.time),
    type: 'line' as const,
    symbol: 'none',
    lineStyle: { width: i === points.length - 1 ? 2.5 : 1.2 },
    color: i === points.length - 1 ? '#d64545' : `hsl(215, 60%, ${78 - (i * 40) / Math.max(1, points.length - 1)}%)`,
    data: (p.profile ?? []).map((q) => [q[key as 'a' | 'b' | 'r'], q.depth]),
    z: i === points.length - 1 ? 10 : 2,
  }));
  const lim = threshold?.allowed;
  const markLines: { xAxis: number; name: string }[] = [];
  if (lim) {
    markLines.push({ xAxis: lim, name: 'Cho phép' });
    if (axis !== 'R') markLines.push({ xAxis: -lim, name: 'Cho phép' });
  }
  if (series.length > 0 && markLines.length) {
    (series[0] as Record<string, unknown>).markLine = {
      symbol: 'none',
      silent: true,
      lineStyle: { color: '#d64545', type: 'dashed' },
      label: { formatter: `${lim} mm`, color: '#d64545', fontFamily: FONT },
      data: markLines,
    };
  }
  const axisName = axis === 'A' ? 'Trục A' : axis === 'B' ? 'Trục B' : 'Tổng hợp';
  // Trục ngang đối xứng, làm tròn lên bội số 10 mm
  let ext = lim ?? 0;
  for (const s of series) for (const [x] of s.data) ext = Math.max(ext, Math.abs(x));
  const step = ext > 50 ? 20 : 10;
  const xMax = Math.max(step, Math.ceil((ext * 1.05) / step) * step);
  return {
    animation: !opts.forPrint,
    textStyle: baseText,
    title: { text: `${inst.code} — chuyển vị tích lũy (${axisName})`, left: 'center', textStyle: { fontSize: 14, fontFamily: FONT } },
    tooltip: opts.forPrint
      ? undefined
      : {
          trigger: 'item',
          formatter: (p: unknown) => {
            const x = p as { seriesName: string; value: [number, number] };
            return `${x.seriesName}<br/>Độ sâu ${x.value[1]} m: <b>${x.value[0].toFixed(2)} mm</b>`;
          },
        },
    legend: { type: 'scroll', bottom: 0, textStyle: { fontFamily: FONT } },
    grid: { left: 56, right: 40, top: 74, bottom: 56 },
    xAxis: {
      type: 'value',
      name: 'mm',
      nameLocation: 'end',
      position: 'top',
      min: axis === 'R' ? 0 : -xMax,
      max: xMax,
      interval: step,
      splitLine: { lineStyle: { color: '#e2e8f0' } },
    },
    yAxis: {
      type: 'value',
      name: 'Độ sâu (m)',
      inverse: true,
      min: 0,
      max: inst.inc?.depth,
      splitLine: { lineStyle: { color: '#e2e8f0' } },
    },
    series,
  };
}

export interface TimeSeriesInput {
  name: string;
  points: { time: string; value: number }[];
}

export function timeOption(
  title: string,
  unit: string,
  input: TimeSeriesInput[],
  project: Project,
  opts: { limits?: number[]; forPrint?: boolean; yName?: string } = {},
): EChartsOption {
  const series = input.map((s, i) => ({
    name: s.name,
    type: 'line' as const,
    showSymbol: s.points.length < 40,
    symbolSize: 4,
    color: SERIES_COLORS[i % SERIES_COLORS.length],
    data: s.points.map((p) => [parseLocal(p.time), p.value]),
  }));
  const extra: Record<string, unknown>[] = [];
  if (project.stages.length) {
    extra.push({
      name: 'Giai đoạn thi công',
      type: 'line',
      data: [],
      markLine: {
        symbol: 'none',
        silent: true,
        lineStyle: { color: '#94a3b8', type: 'dotted' },
        label: { formatter: '{b}', position: 'insideEndTop', fontSize: 10, color: '#64748b', fontFamily: FONT },
        data: project.stages.map((s) => ({ xAxis: parseLocal(s.date), name: s.name })),
      },
    });
  }
  if (opts.limits?.length) {
    extra.push({
      name: 'Ngưỡng cho phép',
      type: 'line',
      data: [],
      markLine: {
        symbol: 'none',
        silent: true,
        lineStyle: { color: '#d64545', type: 'dashed' },
        label: { formatter: `{c} ${unit}`, color: '#d64545', fontFamily: FONT },
        data: opts.limits.map((v) => ({ yAxis: v })),
      },
    });
  }
  return {
    animation: !opts.forPrint,
    textStyle: baseText,
    title: { text: title, left: 'center', textStyle: { fontSize: 14, fontFamily: FONT } },
    tooltip: opts.forPrint
      ? undefined
      : { trigger: 'axis', valueFormatter: (v) => (typeof v === 'number' ? `${v.toFixed(unit === 'm' ? 3 : 2)} ${unit}` : String(v)) },
    legend: { type: 'scroll', bottom: 0, textStyle: { fontFamily: FONT }, data: input.map((s) => s.name) },
    grid: { left: 64, right: 28, top: 44, bottom: 56 },
    xAxis: {
      type: 'time',
      axisLabel: {
        formatter: (v: number) => {
          const d = new Date(v);
          return `${d.getDate()}/${d.getMonth() + 1}`;
        },
      },
      splitLine: { show: false },
    },
    yAxis: { type: 'value', name: opts.yName ?? unit, scale: true, splitLine: { lineStyle: { color: '#e2e8f0' } } },
    series: [...series, ...extra] as EChartsOption['series'],
  };
}

export function settleDistanceOption(sums: InstrumentSummary[], opts: { forPrint?: boolean } = {}): EChartsOption | null {
  const pts = sums
    .filter((s) => s.inst.type === 'SM' && s.latest && s.inst.sm?.distanceToEdge !== undefined)
    .map((s) => ({ name: s.inst.code, value: [s.inst.sm!.distanceToEdge!, s.latest!.metric], level: s.assessment.level }));
  if (pts.length < 2) return null;
  return {
    animation: !opts.forPrint,
    textStyle: baseText,
    title: { text: 'Độ lún theo khoảng cách tới mép hố đào', left: 'center', textStyle: { fontSize: 14, fontFamily: FONT } },
    tooltip: opts.forPrint
      ? undefined
      : {
          formatter: (p: unknown) => {
            const x = p as { name: string; value: [number, number] };
            return `${x.name}: ${x.value[1].toFixed(1)} mm tại ${x.value[0]} m`;
          },
        },
    grid: { left: 64, right: 28, top: 44, bottom: 48 },
    xAxis: { type: 'value', name: 'Khoảng cách (m)', nameLocation: 'middle', nameGap: 28, min: 0 },
    yAxis: { type: 'value', name: 'Độ lún (mm)', inverse: true },
    series: [
      {
        type: 'scatter',
        symbolSize: 11,
        label: { show: true, formatter: '{b}', position: 'right', fontSize: 10, fontFamily: FONT },
        data: pts.map((p) => ({ name: p.name, value: p.value, itemStyle: { color: LEVEL_COLOR[p.level] } })),
      },
    ],
  };
}

/** Bộ biểu đồ chuẩn cho dự án tại một thời điểm (dùng cho báo cáo) */
export function reportCharts(project: Project, sums: InstrumentSummary[]): { title: string; option: EChartsOption; height: number }[] {
  const out: { title: string; option: EChartsOption; height: number }[] = [];
  const incs = sums.filter((s) => s.inst.type === 'INC' && s.series.length > 1);
  for (const s of incs) {
    out.push({
      title: `Profile chuyển vị ${s.inst.code}`,
      option: incProfileOption(s.inst, pickReadings(s.series, 6), 'A', s.threshold, { forPrint: true }),
      height: 620,
    });
  }
  if (incs.length) {
    out.push({
      title: 'Chuyển vị ngang lớn nhất theo thời gian',
      option: timeOption(
        'Chuyển vị ngang lớn nhất theo thời gian',
        'mm',
        incs.map((s) => ({ name: s.inst.code, points: s.series.map((p) => ({ time: p.time, value: p.metric })) })),
        project,
        { forPrint: true, limits: limitsOf(incs) },
      ),
      height: 420,
    });
  }
  const pzs = sums.filter((s) => s.inst.type === 'PZ' && s.series.length);
  if (pzs.length) {
    out.push({
      title: 'Cao độ mực nước theo thời gian',
      option: timeOption(
        'Cao độ mực nước theo thời gian',
        'm',
        pzs.map((s) => ({ name: s.inst.code, points: s.series.map((p) => ({ time: p.time, value: p.level ?? 0 })) })),
        project,
        { forPrint: true, yName: 'Cao độ (m)' },
      ),
      height: 420,
    });
  }
  const sms = sums.filter((s) => s.inst.type === 'SM' && s.series.length);
  if (sms.length) {
    out.push({
      title: 'Độ lún theo thời gian',
      option: timeOption(
        'Độ lún theo thời gian',
        'mm',
        sms.map((s) => ({ name: s.inst.code, points: s.series.map((p) => ({ time: p.time, value: p.metric })) })),
        project,
        { forPrint: true, limits: limitsOf(sms) },
      ),
      height: 420,
    });
    const sd = settleDistanceOption(sms, { forPrint: true });
    if (sd) out.push({ title: 'Độ lún theo khoảng cách tới mép hố đào', option: sd, height: 380 });
  }
  return out;
}

function limitsOf(sums: InstrumentSummary[]): number[] {
  const v = [...new Set(sums.map((s) => s.threshold?.allowed).filter((x): x is number => !!x))];
  return v.length === 1 ? v : [];
}
