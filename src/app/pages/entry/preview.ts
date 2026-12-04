import type { Project, Reading } from '@/core/types';

/** Dự án giả định có thêm một lần đo — để xem trước kết quả trước khi lưu */
export function withReading(project: Project, r: Reading): Project {
  return { ...project, readings: [...project.readings, r] };
}
