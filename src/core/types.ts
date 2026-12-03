// Mô hình dữ liệu GeoStable (lưu cục bộ trong trình duyệt)

export type InstrumentType = 'INC' | 'PZ' | 'SM';

export const TYPE_LABEL: Record<InstrumentType, string> = {
  INC: 'Inclinometer (đo nghiêng)',
  PZ: 'Piezometer (áp lực nước lỗ rỗng)',
  SM: 'Mốc lún',
};

export const TYPE_SHORT: Record<InstrumentType, string> = {
  INC: 'Đo nghiêng',
  PZ: 'Piezometer',
  SM: 'Mốc lún',
};

export type InstrumentStatus = 'active' | 'broken' | 'stopped';

export const STATUS_LABEL: Record<InstrumentStatus, string> = {
  active: 'Hoạt động',
  broken: 'Hỏng',
  stopped: 'Ngừng đo',
};

export interface IncParams {
  /** Chiều sâu ống (m) */
  depth: number;
  /** Bước đọc L (m), mặc định 0,5 */
  interval: number;
  /** Hằng số đầu đo k: số đọc = k·sinθ (VD 20000) */
  probeConstant: number;
}

export interface PzParams {
  /** vw: piezometer dây rung (số đọc B-unit/digit); standpipe: ống đo mực nước hở (nhập độ sâu mực nước) */
  mode: 'vw' | 'standpipe';
  /** Cao độ đầu đo (m) — chỉ dùng cho dây rung */
  tipElevation: number;
  /** Hệ số hiệu chuẩn G (kPa/digit) */
  G: number;
  /** Hệ số nhiệt độ K (kPa/°C) */
  K: number;
  /** Số đọc zero R0 */
  R0: number;
  /** Nhiệt độ zero T0 (°C) */
  T0: number;
}

export interface SmParams {
  /** Khoảng cách tới mép hố đào (m), dùng cho biểu đồ lún theo khoảng cách */
  distanceToEdge?: number;
}

export interface Instrument {
  id: string;
  code: string;
  type: InstrumentType;
  group?: string;
  x?: number;
  y?: number;
  /** Cao độ miệng ống / mốc (m) */
  topElevation?: number;
  installDate?: string;
  status: InstrumentStatus;
  inc?: IncParams;
  pz?: PzParams;
  sm?: SmParams;
  /** Vị trí trên ảnh mặt bằng, tỉ lệ 0..1 */
  planPos?: { x: number; y: number };
}

export interface IncRow {
  depth: number;
  a0: number;
  a180: number;
  b0: number;
  b180: number;
}

export interface Reading {
  id: string;
  instrumentId: string;
  /** Thời điểm đo, dạng 'YYYY-MM-DDTHH:mm' (giờ địa phương) */
  time: string;
  by?: string;
  note?: string;
  /** Loại khỏi tính toán / biểu đồ (lỗi đo) nhưng vẫn lưu vết */
  excluded?: boolean;
  /** Xóa mềm */
  deleted?: boolean;
  /** Inclinometer */
  rows?: IncRow[];
  /** Piezometer: số đọc (digit) hoặc độ sâu mực nước (m); Mốc lún: cao độ (m) */
  value?: number;
  /** Nhiệt độ (°C) — piezometer dây rung */
  temp?: number;
  /** Các phiên bản trước khi sửa */
  history?: { editedAt: string; by?: string; rows?: IncRow[]; value?: number; temp?: number; time: string }[];
}

export type Quantity = 'disp' | 'level' | 'settle';

export const QUANTITY_OF: Record<InstrumentType, Quantity> = {
  INC: 'disp',
  PZ: 'level',
  SM: 'settle',
};

export const QUANTITY_LABEL: Record<Quantity, string> = {
  disp: 'Chuyển vị ngang lớn nhất',
  level: 'Thay đổi mực nước',
  settle: 'Độ lún',
};

export const QUANTITY_UNIT: Record<Quantity, string> = {
  disp: 'mm',
  level: 'm',
  settle: 'mm',
};

export type ThresholdScope =
  | { kind: 'type'; type: InstrumentType }
  | { kind: 'group'; type: InstrumentType; group: string }
  | { kind: 'instrument'; instrumentId: string };

export interface Threshold {
  id: string;
  scope: ThresholdScope;
  /** Giá trị cho phép (đơn vị theo đại lượng) */
  allowed: number;
  /** Tốc độ cho phép (đơn vị/ngày), bỏ trống = không xét */
  rate?: number;
  /** % giá trị cho phép để vào mức Chú ý (mặc định 70) */
  alertPct: number;
  /** % giá trị cho phép để vào mức Cảnh báo (mặc định 85) */
  actionPct: number;
}

export type Level = 0 | 1 | 2 | 3;

export const LEVEL_LABEL: Record<Level, string> = {
  0: 'Bình thường',
  1: 'Chú ý',
  2: 'Cảnh báo',
  3: 'Báo động',
};

export interface Stage {
  id: string;
  name: string;
  /** Ngày bắt đầu YYYY-MM-DD */
  date: string;
  /** Cao độ đáy đào (m) */
  bottomElevation?: number;
}

export interface AlertAck {
  id: string;
  instrumentId: string;
  readingId: string;
  level: Level;
  ackAt: string;
  by?: string;
  note?: string;
}

export interface AuditEntry {
  at: string;
  by?: string;
  action: string;
  detail?: string;
}

export type ReportKind = 'daily' | 'weekly';
export type ReportStatus = 'draft' | 'approved' | 'published';

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  draft: 'Nháp',
  approved: 'Đã duyệt',
  published: 'Đã phát hành',
};

export interface ReportRecord {
  id: string;
  number: string;
  kind: ReportKind;
  /** Ngày báo cáo (YYYY-MM-DD) */
  date: string;
  status: ReportStatus;
  createdAt: string;
  createdBy?: string;
  approvedBy?: string;
  publishedAt?: string;
  comments: string;
  /** Ảnh chụp số liệu tổng hợp khi phát hành (không đổi khi sửa số liệu sau này) */
  snapshot?: unknown;
}

export interface Project {
  id: string;
  name: string;
  code?: string;
  owner?: string;
  contractor?: string;
  monitoringContractor?: string;
  supervisor?: string;
  location?: string;
  excavationDepth?: number;
  /** Quy ước dấu: lún dương (mặc định) */
  settlementPositiveDown: boolean;
  /** Dung sai checksum A0+A180 (số đọc) */
  checksumTolerance: number;
  /** Email nhận cảnh báo (TVGS, chủ đầu tư...) */
  alertEmails: string;
  stages: Stage[];
  instruments: Instrument[];
  readings: Reading[];
  thresholds: Threshold[];
  acks: AlertAck[];
  reports: ReportRecord[];
  audit: AuditEntry[];
  planImage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  version: 1;
  projects: Project[];
  userName: string;
}
