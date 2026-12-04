import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Bảo vệ các import chỉ có tác dụng phụ (CSS) ở điểm vào — thiếu chúng app vẫn chạy nhưng mất toàn bộ giao diện
describe('điểm vào ứng dụng', () => {
  it('main.tsx nạp stylesheet của app', () => {
    const src = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/^import '@\/app\/app\.css';$/m);
  });
});
