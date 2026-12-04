// Dữ liệu mẫu: hố đào 3 tầng hầm, 30 ngày quan trắc. Sinh tất định để kết quả lặp lại được.
import { GAMMA_W } from './calc';
import type { IncRow, Instrument, Project, Reading } from './types';
import { newProject } from './project';
import { addDays, todayLocal, uid } from './util';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAYS = 30;
/** Dấu nhận biết dự án mẫu trong tên dự án */
export const SAMPLE_MARK = '(dữ liệu mẫu)';

function planSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700">
<rect width="1000" height="700" fill="#f4f1ea"/>
<rect x="0" y="600" width="1000" height="100" fill="#dcd6c8"/>
<text x="500" y="660" font-family="sans-serif" font-size="22" fill="#6b6457" text-anchor="middle">ĐƯỜNG NGUYỄN VĂN A</text>
<rect x="250" y="150" width="500" height="380" fill="#e6dccb" stroke="#3d3a33" stroke-width="6"/>
<text x="500" y="345" font-family="sans-serif" font-size="26" fill="#3d3a33" text-anchor="middle">HỐ ĐÀO 3 TẦNG HẦM</text>
<text x="500" y="378" font-family="sans-serif" font-size="18" fill="#6b6457" text-anchor="middle">Sâu 10,5 m · Tường vây D800</text>
<rect x="40" y="170" width="140" height="320" fill="#cfc7b6" stroke="#8b8372" stroke-width="2"/>
<text x="110" y="335" font-family="sans-serif" font-size="16" fill="#5d574b" text-anchor="middle">Nhà dân</text>
<text x="110" y="355" font-family="sans-serif" font-size="16" fill="#5d574b" text-anchor="middle">4 tầng</text>
<rect x="820" y="120" width="150" height="260" fill="#cfc7b6" stroke="#8b8372" stroke-width="2"/>
<text x="895" y="255" font-family="sans-serif" font-size="16" fill="#5d574b" text-anchor="middle">Trường học</text>
<text x="980" y="34" font-family="sans-serif" font-size="17" fill="#3d3a33" text-anchor="end">MẶT BẰNG BỐ TRÍ ĐIỂM QUAN TRẮC (mẫu)</text>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function buildSampleProject(endDate = todayLocal()): Project {
  const rand = rng(20261203);
  const noise = (amp: number) => (rand() * 2 - 1) * amp;
  const p = newProject(`Tòa văn phòng Sao Mai – 3 tầng hầm ${SAMPLE_MARK}`);
  p.code = 'SM-QT-2026';
  p.owner = 'Công ty CP Đầu tư Sao Mai (mẫu)';
  p.contractor = 'Nhà thầu thi công tầng hầm (mẫu)';
  p.monitoringContractor = 'Đơn vị quan trắc (mẫu)';
  p.supervisor = 'Tư vấn giám sát (mẫu)';
  p.location = 'Quận 1, TP. Hồ Chí Minh';
  p.excavationDepth = 10.5;
  p.planImage = planSvg();
  const start = addDays(endDate, -(DAYS - 1));
  const dayAt = (i: number) => addDays(start, i);
  p.stages = [
    { id: uid(), name: 'Đào đợt 1 đến −3,5 m', date: dayAt(0), bottomElevation: -3.5 },
    { id: uid(), name: 'Thi công sàn B1', date: dayAt(8) },
    { id: uid(), name: 'Đào đợt 2 đến −7,2 m', date: dayAt(12), bottomElevation: -7.2 },
    { id: uid(), name: 'Đào đợt 3 đến −10,5 m', date: dayAt(22), bottomElevation: -10.5 },
  ];
  // Mức độ thi công theo ngày (0..1), tăng theo các đợt đào
  const progress = (i: number) => {
    const s = (a: number, b: number, w: number) => w * Math.min(1, Math.max(0, (i - a) / (b - a)));
    return s(0, 8, 0.3) + s(12, 20, 0.35) + s(22, DAYS - 1, 0.35);
  };

  const instruments: Instrument[] = [];
  const readings: Reading[] = [];
  const time = (i: number, minute: number) => `${dayAt(i)}T08:${String(minute).padStart(2, '0')}`;

  // ---- Inclinometer ----
  const incs: [string, number, { x: number; y: number }, string][] = [
    ['IN-01', 22, { x: 0.25, y: 0.38 }, 'Tường vây Tây'],
    ['IN-02', 35.5, { x: 0.5, y: 0.2 }, 'Tường vây Bắc'],
    ['IN-03', 29.5, { x: 0.75, y: 0.45 }, 'Tường vây Đông'],
    ['IN-04', 14, { x: 0.5, y: 0.77 }, 'Tường vây Nam'],
  ];
  const depth = 30;
  const L = 0.5;
  const k = 25000;
  const depths = Array.from({ length: depth / L }, (_, i) => +(L * (i + 1)).toFixed(2));
  for (const [code, target, pos, group] of incs) {
    const inst: Instrument = {
      id: uid(),
      code,
      type: 'INC',
      group,
      status: 'active',
      topElevation: 0.3,
      installDate: addDays(start, -10),
      inc: { depth, interval: L, probeConstant: k },
      planPos: pos,
    };
    instruments.push(inst);
    const base = depths.map((d) => {
      const a = Math.round(noise(300));
      const b = Math.round(noise(300));
      return { depth: d, a, b, csA: 12 + Math.round(noise(3)), csB: -8 + Math.round(noise(3)) };
    });
    const shape = (z: number) => Math.exp(-(((z - 10) / 7) ** 2)) * Math.max(0, 1 - z / 30) ** 0.4;
    const norm = Math.max(...depths.map(shape), shape(0));
    for (let i = 0; i < DAYS; i++) {
      const dmax = target * progress(i);
      const D = (z: number) => (dmax * shape(z)) / norm;
      const rows: IncRow[] = base.map((b, j) => {
        const deeper = depths[j + 1];
        const dd = D(b.depth) - (deeper !== undefined ? D(deeper) : 0);
        const rawA = (dd / 1000) * ((2 * k) / L);
        const rawB = ((0.15 * dd) / 1000) * ((2 * k) / L);
        const nA = i === 0 ? 0 : noise(0.6);
        const nB = i === 0 ? 0 : noise(0.6);
        return {
          depth: b.depth,
          a0: Math.round(b.a + rawA / 2 + nA),
          a180: Math.round(-b.a + b.csA - rawA / 2 + nA),
          b0: Math.round(b.b + rawB / 2 + nB),
          b180: Math.round(-b.b + b.csB - rawB / 2 + nB),
        };
      });
      readings.push({ id: uid(), instrumentId: inst.id, time: time(i, 10), by: 'KS. Mẫu', rows });
    }
  }

  // ---- Piezometer dây rung ----
  const pzs: [string, number, { x: number; y: number }][] = [
    ['PZ-01', -0.6, { x: 0.2, y: 0.17 }],
    ['PZ-02', -1.5, { x: 0.8, y: 0.17 }],
    ['PZ-03', -0.3, { x: 0.8, y: 0.83 }],
    ['PZ-04', -1.0, { x: 0.2, y: 0.83 }],
  ];
  for (const [code, drop, pos] of pzs) {
    const pz = { mode: 'vw' as const, tipElevation: -20, G: 0.125, K: 0.1, R0: 9000, T0: 25 };
    const inst: Instrument = {
      id: uid(),
      code,
      type: 'PZ',
      status: 'active',
      topElevation: 0.4,
      installDate: addDays(start, -10),
      pz,
      planPos: pos,
    };
    instruments.push(inst);
    for (let i = 0; i < DAYS; i++) {
      const level = -2.0 + drop * progress(i) + (i === 0 ? 0 : noise(0.03));
      const temp = +(26.5 + noise(1)).toFixed(1);
      const P = (level - pz.tipElevation) * GAMMA_W;
      const value = Math.round(pz.R0 - (P - pz.K * (temp - pz.T0)) / pz.G);
      readings.push({ id: uid(), instrumentId: inst.id, time: time(i, 30), by: 'KS. Mẫu', value, temp });
    }
  }

  // ---- Mốc lún ----
  const sms: [string, number, number, { x: number; y: number }, string][] = [
    ['SM-01', 9, 8, { x: 0.22, y: 0.1 }, 'Mặt đất'],
    ['SM-02', 13, 4, { x: 0.4, y: 0.12 }, 'Mặt đất'],
    ['SM-03', 22, 2, { x: 0.6, y: 0.12 }, 'Mặt đất'],
    ['SM-04', 11, 6, { x: 0.79, y: 0.3 }, 'Trường học'],
    ['SM-05', 8, 9, { x: 0.79, y: 0.6 }, 'Mặt đất'],
    ['SM-06', 15, 3, { x: 0.6, y: 0.82 }, 'Vỉa hè'],
    ['SM-07', 27, 2, { x: 0.4, y: 0.82 }, 'Vỉa hè'],
    ['SM-08', 12, 5, { x: 0.17, y: 0.66 }, 'Nhà dân'],
    ['SM-09', 16, 4, { x: 0.17, y: 0.4 }, 'Nhà dân'],
    ['SM-10', 5, 12, { x: 0.08, y: 0.76 }, 'Nhà dân'],
  ];
  for (const [code, target, dist, pos, group] of sms) {
    const inst: Instrument = {
      id: uid(),
      code,
      type: 'SM',
      group,
      status: 'active',
      installDate: addDays(start, -10),
      sm: { distanceToEdge: dist },
      planPos: pos,
    };
    const h0 = +(3.2 + rand() * 0.6).toFixed(4);
    inst.topElevation = h0;
    instruments.push(inst);
    for (let i = 0; i < DAYS; i++) {
      const s = target * progress(i) + (i === 0 ? 0 : noise(0.4));
      readings.push({ id: uid(), instrumentId: inst.id, time: time(i, 45), by: 'KS. Mẫu', value: +(h0 - s / 1000).toFixed(4) });
    }
  }

  p.instruments = instruments;
  p.readings = readings;
  p.alertEmails = 'tvgs@example.com, chudautu@example.com';
  p.audit.push({ at: p.createdAt, action: 'Tạo dữ liệu mẫu', detail: `${instruments.length} điểm đo, ${readings.length} lần đo` });
  return p;
}
