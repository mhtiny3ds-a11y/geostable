// Công thức tính toán quan trắc. Mọi hàm ở đây là hàm thuần để kiểm thử đối chiếu với Excel.
import type { Instrument, IncParams, IncRow, Level, Project, PzParams, Reading, Threshold } from './types';

export const FORMULA_VERSION = '1.1';
export const GAMMA_W = 9.81; // kPa/m

// ---------- Thời gian ----------

/** Chuyển 'YYYY-MM-DDTHH:mm' hoặc 'YYYY-MM-DD' (giờ địa phương) thành mili giây */
export function parseLocal(t: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(t);
  if (!m) return NaN;
  return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0).getTime();
}

export function daysBetween(a: string, b: string): number {
  return (parseLocal(b) - parseLocal(a)) / 864e5;
}

export function sortByTime<T extends { time: string }>(list: T[]): T[] {
  return [...list].sort((x, y) => parseLocal(x.time) - parseLocal(y.time));
}

/** Các lần đo hợp lệ (không xóa, không bị loại) của một điểm đo, theo thời gian tăng dần */
export function validReadings(project: Project, instrumentId: string): Reading[] {
  return sortByTime(project.readings.filter((r) => r.instrumentId === instrumentId && !r.deleted && !r.excluded));
}

// ---------- Inclinometer ----------

export interface IncPoint {
  depth: number;
  /** Chuyển vị tích lũy trục A (mm) */
  a: number;
  /** Chuyển vị tích lũy trục B (mm) */
  b: number;
  /** Chuyển vị tổng hợp √(A²+B²) (mm) */
  r: number;
}

const depthKey = (d: number) => Math.round(d * 100);

/** Độ lệch ngang của một đoạn (mm): δ = (R0 − R180) / (2k) · L */
export function incDeviation(r0: number, r180: number, p: IncParams): number {
  return ((r0 - r180) / (2 * p.probeConstant)) * p.interval * 1000;
}

/**
 * Profile chuyển vị tích lũy so với baseline, cộng dồn từ đáy ống (coi đáy cố định) lên:
 * D(z) = Σ_{z_i ≥ z} (δ_i − δ_i^baseline)
 */
export function incProfile(current: IncRow[], baseline: IncRow[], p: IncParams): IncPoint[] {
  const base = new Map(baseline.map((r) => [depthKey(r.depth), r]));
  const rows = current.filter((r) => base.has(depthKey(r.depth))).sort((x, y) => y.depth - x.depth); // sâu nhất trước
  let sa = 0;
  let sb = 0;
  const out: IncPoint[] = [];
  for (const r of rows) {
    const b = base.get(depthKey(r.depth))!;
    sa += incDeviation(r.a0, r.a180, p) - incDeviation(b.a0, b.a180, p);
    sb += incDeviation(r.b0, r.b180, p) - incDeviation(b.b0, b.b180, p);
    out.push({ depth: r.depth, a: sa, b: sb, r: Math.hypot(sa, sb) });
  }
  return out.reverse(); // nông nhất trước
}

export interface ChecksumIssue {
  depth: number;
  axis: 'A' | 'B';
  checksum: number;
  /** Checksum tham chiếu (trung vị dọc ống) */
  mean: number;
}

function median(values: number[]): number {
  const v = [...values].sort((x, y) => x - y);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/**
 * Checksum R0+R180 phải ổn định dọc ống; độ sâu lệch khỏi trung vị quá dung sai bị đánh dấu.
 * Dùng trung vị (không phải trung bình) để một số đọc sai không kéo lệch giá trị tham chiếu.
 */
export function incChecksumIssues(rows: IncRow[], tolerance: number): ChecksumIssue[] {
  if (rows.length === 0) return [];
  const issues: ChecksumIssue[] = [];
  for (const axis of ['A', 'B'] as const) {
    const cs = rows.map((r) => (axis === 'A' ? r.a0 + r.a180 : r.b0 + r.b180));
    const mean = median(cs);
    rows.forEach((r, i) => {
      if (Math.abs(cs[i] - mean) > tolerance) issues.push({ depth: r.depth, axis, checksum: cs[i], mean });
    });
  }
  return issues;
}

/** Độ sâu có trong baseline nhưng thiếu trong lần đo (và ngược lại) */
export function incDepthMismatch(current: IncRow[], baseline: IncRow[]): { missing: number[]; extra: number[] } {
  const c = new Set(current.map((r) => depthKey(r.depth)));
  const b = new Set(baseline.map((r) => depthKey(r.depth)));
  return {
    missing: baseline.filter((r) => !c.has(depthKey(r.depth))).map((r) => r.depth),
    extra: current.filter((r) => !b.has(depthKey(r.depth))).map((r) => r.depth),
  };
}

export function maxOfProfile(profile: IncPoint[]): { value: number; depth: number; a: number; b: number } {
  let best = { value: 0, depth: profile[0]?.depth ?? 0, a: 0, b: 0 };
  for (const p of profile) if (p.r > best.value) best = { value: p.r, depth: p.depth, a: p.a, b: p.b };
  return best;
}

// ---------- Piezometer ----------

/** Áp lực nước lỗ rỗng (kPa): P = G·(R0 − R1) + K·(T1 − T0) */
export function pzPressure(reading: number, temp: number | undefined, p: PzParams): number {
  const t = temp ?? p.T0;
  return p.G * (p.R0 - reading) + p.K * (t - p.T0);
}

/** Cao độ mực nước (m) */
export function pzWaterLevel(inst: Instrument, value: number, temp?: number): number {
  const p = inst.pz!;
  if (p.mode === 'standpipe') return (inst.topElevation ?? 0) - value;
  return p.tipElevation + pzPressure(value, temp, p) / GAMMA_W;
}

// ---------- Mốc lún ----------

/** Độ lún (mm): S = (H_baseline − H_t)·1000, dương = lún (theo quy ước dự án) */
export function settlement(baselineElev: number, elev: number, positiveDown = true): number {
  const s = (baselineElev - elev) * 1000;
  return positiveDown ? s : -s;
}

// ---------- Chuỗi kết quả theo điểm đo ----------

export interface ResultPoint {
  readingId: string;
  time: string;
  /** Giá trị đại lượng so sánh ngưỡng, có dấu: INC = chuyển vị lớn nhất (mm, luôn ≥0); PZ = thay đổi mực nước (m); SM = độ lún (mm) */
  metric: number;
  /** PZ: cao độ mực nước (m); SM: cao độ mốc (m) */
  level?: number;
  /** INC: độ sâu có chuyển vị lớn nhất */
  maxDepth?: number;
  /** INC: thành phần trục A, B (mm, có dấu) tại độ sâu có chuyển vị lớn nhất */
  maxA?: number;
  maxB?: number;
  /** INC: chuyển vị đỉnh ống trục A, B (mm) */
  topA?: number;
  topB?: number;
  profile?: IncPoint[];
}

export function instrumentSeries(project: Project, inst: Instrument): ResultPoint[] {
  const rs = validReadings(project, inst.id);
  if (rs.length === 0) return [];
  const base = rs[0];
  if (inst.type === 'INC') {
    const p = inst.inc!;
    return rs.map((r) => {
      const profile = incProfile(r.rows ?? [], base.rows ?? [], p);
      const m = maxOfProfile(profile);
      return {
        readingId: r.id,
        time: r.time,
        metric: m.value,
        maxDepth: m.depth,
        maxA: m.a,
        maxB: m.b,
        topA: profile[0]?.a ?? 0,
        topB: profile[0]?.b ?? 0,
        profile,
      };
    });
  }
  if (inst.type === 'PZ') {
    const baseLevel = pzWaterLevel(inst, base.value ?? 0, base.temp);
    return rs.map((r) => {
      const level = pzWaterLevel(inst, r.value ?? 0, r.temp);
      return { readingId: r.id, time: r.time, metric: level - baseLevel, level };
    });
  }
  const baseElev = base.value ?? 0;
  return rs.map((r) => ({
    readingId: r.id,
    time: r.time,
    metric: settlement(baseElev, r.value ?? 0, project.settlementPositiveDown),
    level: r.value,
  }));
}

/**
 * Khoảng thời gian tối thiểu (ngày) để tính tốc độ. Hai lần đo cách nhau vài giờ mà chia cho
 * số ngày sẽ khuếch đại sai số đo thành tốc độ rất lớn, nên tốc độ luôn được tính trên ≥ ~1 ngày.
 */
export const MIN_RATE_SPAN = 0.9;

/**
 * Điểm tham chiếu để tính tốc độ của điểm thứ `index`: lần đo gần nhất cách ≥ MIN_RATE_SPAN ngày.
 * Nếu chưa có (mới đo trong ngày đầu) thì lấy lần đo sớm nhất trước đó.
 */
export function rateReference(series: ResultPoint[], index: number): ResultPoint | undefined {
  const cur = series[index];
  if (!cur || index === 0) return undefined;
  for (let i = index - 1; i >= 0; i--) if (daysBetween(series[i].time, cur.time) >= MIN_RATE_SPAN) return series[i];
  return series[0];
}

/**
 * Tốc độ thay đổi (đơn vị/ngày, trị tuyệt đối) giữa hai điểm kết quả.
 * Khoảng cách dưới 1 ngày được tính như 1 ngày (thay đổi trong ngày), không ngoại suy.
 */
export function rateBetween(prev: ResultPoint, cur: ResultPoint): number | null {
  const span = daysBetween(prev.time, cur.time);
  if (!(span > 0)) return null;
  const d = Math.max(span, 1);
  if (cur.profile && prev.profile) {
    // INC: thay đổi lớn nhất theo độ sâu
    const pm = new Map(prev.profile.map((p) => [depthKey(p.depth), p]));
    let worst = 0;
    for (const c of cur.profile) {
      const q = pm.get(depthKey(c.depth));
      if (q) worst = Math.max(worst, Math.hypot(c.a - q.a, c.b - q.b));
    }
    return worst / d;
  }
  return Math.abs(cur.metric - prev.metric) / d;
}

// ---------- Ngưỡng ----------

export function resolveThreshold(project: Project, inst: Instrument): Threshold | undefined {
  const ts = project.thresholds;
  return (
    ts.find((t) => t.scope.kind === 'instrument' && t.scope.instrumentId === inst.id) ??
    ts.find((t) => t.scope.kind === 'group' && t.scope.type === inst.type && !!inst.group && t.scope.group === inst.group) ??
    ts.find((t) => t.scope.kind === 'type' && t.scope.type === inst.type)
  );
}

export function levelOfRatio(ratio: number, t: Threshold): Level {
  if (!(ratio >= 0) || !isFinite(ratio)) return 0;
  if (ratio >= 1) return 3;
  const action = Math.min(t.actionPct, 100) / 100;
  const alert = Math.min(t.alertPct, t.actionPct, 100) / 100;
  if (ratio >= action) return 2;
  if (ratio >= alert) return 1;
  return 0;
}

export interface Assessment {
  level: Level;
  valueLevel: Level;
  rateLevel: Level;
  /** Tỉ lệ so với giá trị cho phép (0..) */
  ratio: number | null;
}

/** Ngưỡng kép: mức cao nhất giữa giá trị tuyệt đối và tốc độ */
export function assess(metric: number | null, rate: number | null, t: Threshold | undefined): Assessment {
  if (!t || metric === null) return { level: 0, valueLevel: 0, rateLevel: 0, ratio: null };
  const ratio = t.allowed > 0 ? Math.abs(metric) / t.allowed : null;
  const valueLevel = ratio === null ? 0 : levelOfRatio(ratio, t);
  const rateLevel = t.rate && rate !== null ? levelOfRatio(rate / t.rate, t) : 0;
  return { level: Math.max(valueLevel, rateLevel) as Level, valueLevel, rateLevel, ratio };
}

// ---------- Tổng hợp theo điểm đo ----------

export interface InstrumentSummary {
  inst: Instrument;
  series: ResultPoint[];
  latest?: ResultPoint;
  prev?: ResultPoint;
  /** Thay đổi so với lần đo trước (có dấu) */
  delta: number | null;
  /** Tốc độ (đơn vị/ngày) so với lần đo gần nhất cách ≥ ~1 ngày */
  rate: number | null;
  threshold?: Threshold;
  assessment: Assessment;
}

/** Tổng hợp một điểm đo tại thời điểm `asOf` (bao gồm các lần đo đến hết thời điểm này) */
export function summarize(project: Project, inst: Instrument, asOf?: string): InstrumentSummary {
  let series = instrumentSeries(project, inst);
  if (asOf) {
    const limit = parseLocal(asOf);
    series = series.filter((p) => parseLocal(p.time) <= limit);
  }
  const latest = series.at(-1);
  const prev = series.length > 1 ? series.at(-2) : undefined;
  const delta = latest && prev ? latest.metric - prev.metric : null;
  const ref = rateReference(series, series.length - 1);
  const rate = latest && ref ? rateBetween(ref, latest) : null;
  const threshold = resolveThreshold(project, inst);
  const assessment = assess(latest ? latest.metric : null, rate, threshold);
  return { inst, series, latest, prev, delta, rate, threshold, assessment };
}

export function summarizeAll(project: Project, asOf?: string): InstrumentSummary[] {
  return project.instruments.map((i) => summarize(project, i, asOf));
}

/** Kiểm tra giá trị nhảy bất thường: |Δ| > 3σ của các bước thay đổi trước (cần ≥5 bước) */
export function isSpike(history: number[], next: number): boolean {
  if (history.length < 6) return false;
  const diffs = history.slice(1).map((v, i) => v - history[i]);
  const mean = diffs.reduce((s, v) => s + v, 0) / diffs.length;
  const sd = Math.sqrt(diffs.reduce((s, v) => s + (v - mean) ** 2, 0) / diffs.length);
  const step = next - history[history.length - 1];
  const floor = Math.max(sd, Math.abs(mean) * 0.5, 1e-6);
  return Math.abs(step - mean) > 3 * floor;
}

/** Thống kê trong khoảng thời gian [from, to] cho báo cáo tuần */
export function periodStats(series: ResultPoint[], from: string, to: string) {
  const a = parseLocal(from);
  const b = parseLocal(to);
  const pts = series.filter((p) => {
    const t = parseLocal(p.time);
    return t >= a && t <= b;
  });
  if (pts.length === 0) return null;
  const vals = pts.map((p) => p.metric);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const d = daysBetween(first.time, last.time);
  return {
    count: pts.length,
    max: Math.max(...vals),
    min: Math.min(...vals),
    change: last.metric - first.metric,
    avgRate: d > 0 ? (last.metric - first.metric) / d : null,
  };
}
