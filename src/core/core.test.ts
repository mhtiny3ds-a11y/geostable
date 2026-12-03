import { describe, expect, it } from 'vitest';
import {
  assess,
  incChecksumIssues,
  incDeviation,
  incProfile,
  isSpike,
  pzPressure,
  pzWaterLevel,
  settlement,
  summarize,
  summarizeAll,
  periodStats,
  instrumentSeries,
} from './calc';
import { autoComments } from './comments';
import { parseDateCell, parseIncText, parseInstruments, parseScalarBulk, parseTable } from './parse';
import { buildSampleProject } from './sample';
import type { Instrument, Threshold } from './types';
import { fmtNum, newProject, parseNum, uid } from './util';

const inc = { depth: 1, interval: 0.5, probeConstant: 20000 };

describe('Inclinometer', () => {
  it('tính độ lệch một đoạn theo δ = (A0 − A180)/(2k)·L', () => {
    // (40 − (−40)) / 40000 · 0,5 m = 0,001 m = 1 mm
    expect(incDeviation(40, -40, inc)).toBeCloseTo(1, 10);
  });

  it('cộng dồn từ đáy ống lên và trừ baseline', () => {
    const baseline = [
      { depth: 0.5, a0: 10, a180: -10, b0: 0, b180: 0 },
      { depth: 1.0, a0: 5, a180: -5, b0: 0, b180: 0 },
    ];
    const current = [
      { depth: 0.5, a0: 90, a180: -90, b0: 0, b180: 0 }, // +80 mỗi chiều → +2 mm
      { depth: 1.0, a0: 45, a180: -45, b0: 40, b180: -40 }, // A +1 mm, B +1 mm
    ];
    const prof = incProfile(current, baseline, inc);
    expect(prof.map((p) => p.depth)).toEqual([0.5, 1.0]);
    expect(prof[1].a).toBeCloseTo(1);
    expect(prof[1].b).toBeCloseTo(1);
    expect(prof[0].a).toBeCloseTo(3);
    expect(prof[0].b).toBeCloseTo(1);
    expect(prof[0].r).toBeCloseTo(Math.hypot(3, 1));
  });

  it('bỏ qua độ sâu không có trong baseline', () => {
    const prof = incProfile(
      [{ depth: 0.5, a0: 1, a180: -1, b0: 0, b180: 0 }, { depth: 7, a0: 999, a180: 0, b0: 0, b180: 0 }],
      [{ depth: 0.5, a0: 1, a180: -1, b0: 0, b180: 0 }],
      inc,
    );
    expect(prof).toHaveLength(1);
    expect(prof[0].a).toBe(0);
  });

  it('đánh dấu checksum bất thường', () => {
    const rows = [
      { depth: 0.5, a0: 100, a180: -90, b0: 0, b180: 0 },
      { depth: 1, a0: 100, a180: -88, b0: 0, b180: 0 },
      { depth: 1.5, a0: 100, a180: -10, b0: 0, b180: 0 },
    ];
    const issues = incChecksumIssues(rows, 30);
    expect(issues.map((i) => i.depth)).toEqual([1.5]);
  });
});

describe('Piezometer và mốc lún', () => {
  const pz = { mode: 'vw' as const, tipElevation: -20, G: 0.125, K: 0.1, R0: 9000, T0: 25 };
  it('áp lực P = G(R0 − R1) + K(T1 − T0)', () => {
    expect(pzPressure(8000, 27, pz)).toBeCloseTo(125.2);
  });
  it('cao độ mực nước = cao độ đầu đo + P/γw', () => {
    const inst = { id: 'a', code: 'PZ', type: 'PZ', status: 'active', pz } as Instrument;
    expect(pzWaterLevel(inst, 8000, 27)).toBeCloseTo(-20 + 125.2 / 9.81, 6);
    const sp = { ...inst, topElevation: 1.2, pz: { ...pz, mode: 'standpipe' as const } };
    expect(pzWaterLevel(sp, 3.4)).toBeCloseTo(-2.2);
  });
  it('độ lún S = (H0 − Ht)·1000', () => {
    expect(settlement(3.5, 3.488)).toBeCloseTo(12);
    expect(settlement(3.5, 3.488, false)).toBeCloseTo(-12);
  });
});

describe('Ngưỡng', () => {
  const t: Threshold = { id: 't', scope: { kind: 'type', type: 'SM' }, allowed: 40, rate: 2, alertPct: 70, actionPct: 85 };
  it('xếp mức theo giá trị', () => {
    expect(assess(10, 0, t).level).toBe(0);
    expect(assess(28, 0, t).level).toBe(1);
    expect(assess(34, 0, t).level).toBe(2);
    expect(assess(-40, 0, t).level).toBe(3);
  });
  it('ngưỡng kép: lấy mức cao hơn giữa giá trị và tốc độ', () => {
    const a = assess(5, 2.5, t);
    expect(a.valueLevel).toBe(0);
    expect(a.rateLevel).toBe(3);
    expect(a.level).toBe(3);
  });
  it('ưu tiên ngưỡng riêng của điểm, rồi nhóm, rồi loại', () => {
    const p = newProject('x');
    p.thresholds = p.thresholds.map((t) => ({ ...t, rate: undefined })); // chỉ xét giá trị
    const inst: Instrument = { id: uid(), code: 'SM-1', type: 'SM', group: 'Nhà dân', status: 'active' };
    p.instruments.push(inst);
    p.readings.push({ id: 'r1', instrumentId: inst.id, time: '2026-01-01T08:00', value: 3.5 });
    p.readings.push({ id: 'r2', instrumentId: inst.id, time: '2026-01-03T08:00', value: 3.485 });
    expect(summarize(p, inst).assessment.level).toBe(0); // mặc định 30 mm → 15 mm = 50%
    p.thresholds.push({ id: 'g', scope: { kind: 'group', type: 'SM', group: 'Nhà dân' }, allowed: 20, alertPct: 70, actionPct: 85 });
    expect(summarize(p, inst).assessment.level).toBe(1);
    p.thresholds.push({ id: 'i', scope: { kind: 'instrument', instrumentId: inst.id }, allowed: 15, alertPct: 70, actionPct: 85 });
    const s = summarize(p, inst);
    expect(s.assessment.level).toBe(3);
    expect(s.rate).toBeCloseTo(7.5); // 15 mm / 2 ngày
  });
  it('lần đo bị loại không tính', () => {
    const p = newProject('x');
    const inst: Instrument = { id: uid(), code: 'SM-1', type: 'SM', status: 'active' };
    p.instruments.push(inst);
    p.readings.push({ id: 'r1', instrumentId: inst.id, time: '2026-01-01T08:00', value: 3.5 });
    p.readings.push({ id: 'r2', instrumentId: inst.id, time: '2026-01-02T08:00', value: 3.2, excluded: true });
    p.readings.push({ id: 'r3', instrumentId: inst.id, time: '2026-01-03T08:00', value: 3.498 });
    expect(summarize(p, inst).latest!.metric).toBeCloseTo(2);
  });
});

describe('Đọc file', () => {
  it('nhận dấu chấm phẩy và số thập phân dấu phẩy', () => {
    expect(parseTable('a;b\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']]);
    expect(parseNum('1,5')).toBe(1.5);
    expect(parseNum('1.234,5')).toBe(1234.5);
    expect(parseNum('-12.25')).toBe(-12.25);
  });
  it('đọc file inclinometer có dòng tiêu đề máy đọc', () => {
    const text = 'Probe: 12345\nHole: IN-01\nDepth (m)\tA+\tA-\tB+\tB-\n0,5\t100\t-90\t5\t-6\n1,0\t80\t-70\t4\t-5\n';
    const r = parseIncText(text);
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toEqual({ depth: 0.5, a0: 100, a180: -90, b0: 5, b180: -6 });
  });
  it('đọc ngày dd/mm/yyyy và yyyy-mm-dd', () => {
    expect(parseDateCell('03/12/2026 07:15')).toBe('2026-12-03T07:15');
    expect(parseDateCell('2026-12-03')).toBe('2026-12-03T08:00');
    expect(parseDateCell('abc')).toBeUndefined();
  });
  it('nhập hàng loạt piezometer / mốc lún theo mã điểm', () => {
    const insts: Instrument[] = [
      { id: '1', code: 'SM-01', type: 'SM', status: 'active' },
      { id: '2', code: 'PZ-01', type: 'PZ', status: 'active' },
    ];
    const r = parseScalarBulk('Mã điểm,Ngày giờ,Giá trị,Nhiệt độ\nsm-01,03/12/2026,"3,4521",\nPZ-01,03/12/2026 09:00,8123,26.5\nXX,03/12/2026,1,', insts);
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toMatchObject({ instrumentId: '1', value: 3.4521, time: '2026-12-03T08:00' });
    expect(r.items[1]).toMatchObject({ instrumentId: '2', value: 8123, temp: 26.5 });
    expect(r.warnings.some((w) => w.includes('XX'))).toBe(true);
  });
  it('nhập danh sách điểm đo', () => {
    const r = parseInstruments('Mã;Loại;Nhóm;X (m);Chiều sâu (m);G;R0\nIN-01;INC;Tường Bắc;12,5;28;;\nPZ-01;Piezometer;;;;0,125;9000\nA;?;;;;;', []);
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toMatchObject({ code: 'IN-01', type: 'INC', group: 'Tường Bắc', x: 12.5 });
    expect(r.items[0].inc!.depth).toBe(28);
    expect(r.items[1].pz).toMatchObject({ G: 0.125, R0: 9000, mode: 'vw' });
    expect(r.warnings).toHaveLength(1);
  });
});

describe('Dữ liệu mẫu và nhận xét', () => {
  const p = buildSampleProject('2026-12-03');
  const sums = summarizeAll(p);
  const levelOf = (code: string) => sums.find((s) => s.inst.code === code)!.assessment.level;
  it('tạo đủ 18 điểm đo, 30 ngày', () => {
    expect(p.instruments).toHaveLength(18);
    expect(p.readings).toHaveLength(18 * 30);
  });
  it('khôi phục đúng chuyển vị mục tiêu', () => {
    const s = sums.find((x) => x.inst.code === 'IN-02')!;
    expect(s.latest!.metric).toBeGreaterThan(34);
    expect(s.latest!.metric).toBeLessThan(38);
    expect(s.latest!.maxDepth).toBeGreaterThan(6);
    expect(s.latest!.maxDepth).toBeLessThan(13);
  });
  it('có điểm ở các mức cảnh báo khác nhau', () => {
    expect(levelOf('IN-01')).toBe(0);
    expect(levelOf('IN-02')).toBe(2);
    expect(levelOf('IN-03')).toBe(1);
    expect(levelOf('PZ-02')).toBe(1);
    expect(levelOf('SM-07')).toBe(2);
  });
  it('mực nước PZ-02 hạ khoảng 1,5 m', () => {
    const s = sums.find((x) => x.inst.code === 'PZ-02')!;
    expect(s.latest!.metric).toBeCloseTo(-1.5, 0);
  });
  it('nhận xét tự động nêu điểm vượt ngưỡng', () => {
    const c = autoComments(sums);
    expect(c).toContain('IN-02');
    expect(c).toContain('SM-07');
    expect(c).toContain('Kiến nghị');
  });
  it('thống kê theo kỳ', () => {
    const s = sums.find((x) => x.inst.code === 'SM-07')!;
    const st = periodStats(instrumentSeries(p, s.inst), '2026-11-27', '2026-12-03T23:59')!;
    expect(st.count).toBe(7);
    expect(st.max).toBeGreaterThan(st.min);
  });
});

describe('Tiện ích', () => {
  it('định dạng số kiểu Việt Nam', () => {
    expect(fmtNum(12.345, 2)).toBe('12,35');
    expect(fmtNum(-1.5, 1)).toBe('−1,5');
    expect(fmtNum(1.5, 1, true)).toBe('+1,5');
    expect(fmtNum(null)).toBe('—');
  });
  it('phát hiện giá trị nhảy bất thường', () => {
    const h = [0, 1, 2, 3, 4, 5, 6];
    expect(isSpike(h, 7)).toBe(false);
    expect(isSpike(h, 40)).toBe(true);
  });
});
