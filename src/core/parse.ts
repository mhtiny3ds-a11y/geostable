// Đọc số liệu từ CSV / TSV (dán từ Excel)
import type { IncRow, Instrument, InstrumentType } from './types';
import { norm, parseNum, uid } from './util';

/** Tách bảng; tự nhận dấu phân cách tab / chấm phẩy / phẩy, có hỗ trợ ngoặc kép */
export function parseTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const sample = clean.split('\n').slice(0, 20).join('\n');
  const count = (c: string) => sample.split(c).length - 1;
  const delim = count('\t') > 0 ? '\t' : count(';') >= count(',') && count(';') > 0 ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQ) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') inQ = true;
    else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ''));
}

function findCol(header: string[], aliases: string[], exclude: number[] = []): number {
  // Bỏ phần đơn vị trong ngoặc: "X (m)" -> "x"
  const h = header.map((s) => norm(s.replace(/\(.*?\)|\[.*?\]/g, '')));
  for (const a of aliases) {
    const i = h.findIndex((x, j) => x === a && !exclude.includes(j));
    if (i >= 0) return i;
  }
  for (const a of aliases) {
    const i = h.findIndex((x, j) => a.length >= 3 && x.startsWith(a) && !exclude.includes(j));
    if (i >= 0) return i;
  }
  return -1;
}

const INC_ALIASES = {
  depth: ['depth', 'dosau', 'z', 'depthm', 'dosaum', 'sau', 'do-sau'],
  a0: ['a0', 'a+', 'aplus', 'a0deg', 'apos'],
  a180: ['a180', 'a-', 'aminus', 'a180deg', 'aneg'],
  b0: ['b0', 'b+', 'bplus', 'b0deg', 'bpos'],
  b180: ['b180', 'b-', 'bminus', 'b180deg', 'bneg'],
};

export interface ParseResult<T> {
  items: T[];
  warnings: string[];
}

/** Đọc file inclinometer: các cột Độ sâu, A0, A180, B0, B180 (tên cột linh hoạt, bỏ qua dòng tiêu đề máy đọc) */
export function parseIncText(text: string): ParseResult<IncRow> {
  const table = parseTable(text);
  const warnings: string[] = [];
  let start = 0;
  let cols = { depth: 0, a0: 1, a180: 2, b0: 3, b180: 4 };
  const hi = table.findIndex((r) => findCol(r, INC_ALIASES.depth) >= 0 && findCol(r, INC_ALIASES.a0) >= 0);
  if (hi >= 0) {
    const h = table[hi];
    cols = {
      depth: findCol(h, INC_ALIASES.depth),
      a0: findCol(h, INC_ALIASES.a0),
      a180: findCol(h, INC_ALIASES.a180),
      b0: findCol(h, INC_ALIASES.b0),
      b180: findCol(h, INC_ALIASES.b180),
    };
    start = hi + 1;
    if (cols.a180 < 0) warnings.push('Không thấy cột A180 — cần đủ hai chiều đọc 0° và 180°.');
  } else {
    // Không có tiêu đề: lấy các dòng có ít nhất 5 cột số
    start = table.findIndex((r) => r.filter((c) => parseNum(c) !== undefined).length >= 5);
    if (start < 0) return { items: [], warnings: ['Không nhận ra dữ liệu: cần các cột Độ sâu, A0, A180, B0, B180.'] };
    warnings.push('Không có dòng tiêu đề — giả định thứ tự cột: Độ sâu, A0, A180, B0, B180.');
  }
  const items: IncRow[] = [];
  const seen = new Set<number>();
  for (let i = start; i < table.length; i++) {
    const r = table[i];
    const depth = parseNum(r[cols.depth]);
    const a0 = parseNum(r[cols.a0]);
    const a180 = cols.a180 >= 0 ? parseNum(r[cols.a180]) : undefined;
    if (depth === undefined || a0 === undefined || a180 === undefined) continue;
    const b0 = cols.b0 >= 0 ? (parseNum(r[cols.b0]) ?? 0) : 0;
    const b180 = cols.b180 >= 0 ? (parseNum(r[cols.b180]) ?? 0) : 0;
    const key = Math.round(depth * 100);
    if (seen.has(key)) {
      warnings.push(`Độ sâu ${depth} m bị trùng — giữ dòng đầu tiên.`);
      continue;
    }
    seen.add(key);
    items.push({ depth, a0, a180, b0, b180 });
  }
  if (cols.b0 < 0) warnings.push('Không có cột trục B — trục B được coi bằng 0.');
  items.sort((a, b) => a.depth - b.depth);
  return { items, warnings };
}

/** Đọc ngày: dd/mm/yyyy [HH:mm], yyyy-mm-dd [HH:mm], hoặc số ngày Excel */
export function parseDateCell(s: string, fallbackTime = '08:00'): string | undefined {
  const t = s.trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(t);
  const pad = (n: string | number) => String(n).padStart(2, '0');
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}T${m[4] ? pad(m[4]) + ':' + m[5] : fallbackTime}`;
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2}))?/.exec(t);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}T${m[4] ? pad(m[4]) + ':' + m[5] : fallbackTime}`;
  const serial = Number(t);
  if (/^\d{5}(\.\d+)?$/.test(t) && serial > 30000) {
    const ms = Math.round((serial - 25569) * 864e5);
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  return undefined;
}

export interface ScalarItem {
  instrumentId: string;
  code: string;
  time: string;
  value: number;
  temp?: number;
}

/** Nhập hàng loạt piezometer / mốc lún: các cột Mã điểm, Ngày giờ, Giá trị, (Nhiệt độ) */
export function parseScalarBulk(text: string, instruments: Instrument[]): ParseResult<ScalarItem> {
  const table = parseTable(text);
  const warnings: string[] = [];
  if (table.length === 0) return { items: [], warnings: ['Không có dữ liệu.'] };
  const h = table[0];
  let c = {
    code: findCol(h, ['ma', 'madiem', 'code', 'diem', 'point', 'id', 'ten']),
    time: findCol(h, ['ngaygio', 'thoigian', 'ngay', 'date', 'time', 'datetime']),
    value: findCol(h, ['giatri', 'value', 'sodoc', 'caodo', 'reading', 'doc', 'dosaumucnuoc']),
    temp: findCol(h, ['nhietdo', 'temp', 'temperature', 't']),
  };
  let start = 1;
  if (c.code < 0 || c.time < 0 || c.value < 0) {
    c = { code: 0, time: 1, value: 2, temp: 3 };
    start = 0;
    warnings.push('Không có tiêu đề đầy đủ — giả định thứ tự cột: Mã điểm, Ngày giờ, Giá trị, Nhiệt độ.');
  }
  const byCode = new Map(instruments.map((i) => [norm(i.code), i]));
  const items: ScalarItem[] = [];
  for (let i = start; i < table.length; i++) {
    const r = table[i];
    const code = (r[c.code] ?? '').trim();
    if (!code) continue;
    const inst = byCode.get(norm(code));
    const line = i + 1;
    if (!inst) {
      warnings.push(`Dòng ${line}: không có điểm đo "${code}".`);
      continue;
    }
    if (inst.type === 'INC') {
      warnings.push(`Dòng ${line}: ${code} là inclinometer — nhập ở mục đo nghiêng.`);
      continue;
    }
    const time = parseDateCell(r[c.time] ?? '');
    const value = parseNum(r[c.value]);
    if (!time || value === undefined) {
      warnings.push(`Dòng ${line}: thiếu ngày hoặc giá trị.`);
      continue;
    }
    const temp = c.temp >= 0 ? parseNum(r[c.temp]) : undefined;
    items.push({ instrumentId: inst.id, code: inst.code, time, value, temp });
  }
  return { items, warnings };
}

function parseType(s: string): InstrumentType | undefined {
  const n = norm(s);
  if (['inc', 'in', 'inclinometer', 'donghieng', 'ongnghieng'].some((a) => n.startsWith(a))) return 'INC';
  if (['pz', 'piezometer', 'piezo', 'apluc', 'ongdomucnuoc'].some((a) => n.startsWith(a))) return 'PZ';
  if (['sm', 'lun', 'moclun', 'settlement', 'moc'].some((a) => n.startsWith(a))) return 'SM';
  return undefined;
}

/** Danh sách điểm đo từ Excel */
export function parseInstruments(text: string, existingCodes: string[] = []): ParseResult<Instrument> {
  const table = parseTable(text);
  const warnings: string[] = [];
  if (table.length < 2) return { items: [], warnings: ['Cần dòng tiêu đề và ít nhất một điểm đo.'] };
  const h = table[0];
  const col = (a: string[], exclude?: number[]) => findCol(h, a, exclude);
  // Xác định cột "Cao độ đầu đo" trước để "Cao độ…" chung chung không nhận nhầm sang cột này
  const tip = col(['caododaudo', 'tip', 'tipelevation']);
  const c = {
    code: col(['ma', 'madiem', 'code']),
    type: col(['loai', 'type', 'thietbi']),
    group: col(['nhom', 'group']),
    x: col(['x']),
    y: col(['y']),
    top: col(['caodomieng', 'caodo', 'elevation', 'top'], [tip]),
    install: col(['ngaylap', 'ngaylapdat', 'install']),
    depth: col(['chieusau', 'depth', 'chieusauong']),
    interval: col(['buocdoc', 'interval', 'buoc']),
    k: col(['hangso', 'hangsok', 'k-probe', 'probeconstant', 'hangsodaudo']),
    pzMode: col(['kieupz', 'kieu', 'mode']),
    tip,
    G: col(['g']),
    K: col(['k']),
    R0: col(['r0']),
    T0: col(['t0']),
    dist: col(['khoangcach', 'khoangcachmephodao', 'distance']),
  };
  if (c.code < 0 || c.type < 0) return { items: [], warnings: ['Thiếu cột "Mã" hoặc "Loại".'] };
  const codes = new Set(existingCodes.map(norm));
  const items: Instrument[] = [];
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '') : '');
  const num = (r: string[], i: number) => (i >= 0 ? parseNum(r[i]) : undefined);
  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const code = get(r, c.code).trim();
    if (!code) continue;
    const type = parseType(get(r, c.type));
    if (!type) {
      warnings.push(`Dòng ${i + 1}: loại "${get(r, c.type)}" không hợp lệ (INC / PZ / SM).`);
      continue;
    }
    if (codes.has(norm(code))) {
      warnings.push(`Dòng ${i + 1}: mã ${code} đã tồn tại — bỏ qua.`);
      continue;
    }
    codes.add(norm(code));
    const install = parseDateCell(get(r, c.install));
    const inst: Instrument = {
      id: uid(),
      code,
      type,
      group: get(r, c.group).trim() || undefined,
      x: num(r, c.x),
      y: num(r, c.y),
      topElevation: num(r, c.top),
      installDate: install?.slice(0, 10),
      status: 'active',
    };
    if (type === 'INC')
      inst.inc = { depth: num(r, c.depth) ?? 30, interval: num(r, c.interval) ?? 0.5, probeConstant: num(r, c.k) ?? 25000 };
    if (type === 'PZ') {
      const standpipe = norm(get(r, c.pzMode)).startsWith('ho') || norm(get(r, c.pzMode)).startsWith('standpipe');
      inst.pz = {
        mode: standpipe ? 'standpipe' : 'vw',
        tipElevation: num(r, c.tip) ?? 0,
        G: num(r, c.G) ?? 0,
        K: num(r, c.K) ?? 0,
        R0: num(r, c.R0) ?? 0,
        T0: num(r, c.T0) ?? 25,
      };
    }
    if (type === 'SM') inst.sm = { distanceToEdge: num(r, c.dist) };
    items.push(inst);
  }
  return { items, warnings };
}
