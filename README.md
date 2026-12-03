# GeoStable

Phần mềm tạo báo cáo quan trắc hố đào tự động. Nhập số liệu đo (inclinometer, piezometer, lún), phần mềm vẽ biểu đồ, so với ngưỡng cảnh báo và xuất báo cáo ngày/tuần theo mẫu chủ đầu tư.

- Trang giới thiệu: https://mhtiny3ds-a11y.github.io/geostable/
- Ứng dụng: https://mhtiny3ds-a11y.github.io/geostable/app/
- Dùng thử với dữ liệu mẫu: https://mhtiny3ds-a11y.github.io/geostable/app/?demo=1

## Tính năng (MVP)

| Module | Nội dung |
| --- | --- |
| Dự án & điểm đo | Thông tin công trình, giai đoạn thi công, điểm đo INC/PZ/SM, nhập danh sách từ CSV, ảnh mặt bằng và vị trí điểm |
| Nhập số liệu | Inclinometer: dán từ Excel hoặc file CSV/TXT của bộ đọc (A0, A180, B0, B180). Piezometer & mốc lún: bảng nhập theo ngày, dán cả cột; nhập CSV hàng loạt nhiều ngày |
| Kiểm tra | Checksum A0+A180, độ sâu thiếu so với baseline, giá trị nhảy bất thường (> 3σ), trùng thời điểm |
| Tính toán | Chuyển vị tích lũy theo độ sâu (trục A, B, tổng hợp), mực nước piezometer dây rung có hiệu chỉnh nhiệt độ, độ lún, tốc độ/ngày |
| Ngưỡng | 3 mức Chú ý / Cảnh báo / Báo động theo giá trị và tốc độ; theo loại, nhóm hoặc từng điểm |
| Biểu đồ | Profile đo nghiêng, chuyển vị/mực nước/độ lún theo thời gian kèm mốc thi công, lún theo khoảng cách tới mép hố |
| Báo cáo | Báo cáo ngày/tuần: xem trước, nhận xét tự động, duyệt → phát hành (khóa số liệu), xuất Word (.docx) và in PDF |
| Lưu vết | Sửa số liệu tạo phiên bản mới, xóa mềm, nhật ký thao tác, xác nhận cảnh báo |

## Công thức

- Inclinometer: δᵢ = (A0ᵢ − A180ᵢ) / (2k) · L; D(z) = Σ_{zᵢ ≥ z} (δᵢ − δᵢ^baseline), cộng dồn từ đáy ống (coi cố định).
- Piezometer dây rung: P = G·(R0 − R1) + K·(T1 − T0); cao độ mực nước = cao độ đầu đo + P / 9,81.
- Mốc lún: S = (H₀ − Hₜ) · 1000 (mm), dương = lún.

Mã nguồn công thức: `src/core/calc.ts`, kiểm thử: `src/core/core.test.ts`.

## Kiến trúc

Ứng dụng tĩnh (React + TypeScript + Vite), chạy hoàn toàn trên trình duyệt để triển khai được trên GitHub Pages:

- Dữ liệu lưu trong IndexedDB của trình duyệt; sao lưu/khôi phục bằng file `.json`.
- Biểu đồ: ECharts. Báo cáo Word: thư viện `docx` (tải khi cần).
- Landing page: `index.html` ở gốc; web app: `app/index.html` (phục vụ tại `/app/`).

Khác với đặc tả đầy đủ (FastAPI + PostgreSQL + worker), bản này chưa có máy chủ nên **chưa có**: đăng nhập nhiều người dùng, đồng bộ giữa các máy, email cảnh báo tự động (thay bằng nút soạn email), link chia sẻ chỉ đọc cho TVGS, tải template Word riêng của chủ đầu tư, đọc trực tiếp file .xlsx (dán từ Excel hoặc lưu CSV).

## Phát triển

```bash
npm install
npm run dev      # http://localhost:5173/geostable/
npm test         # kiểm thử công thức và đọc file
npm run build    # xuất ra dist/
```

Mỗi lần đẩy lên `main`, GitHub Actions chạy kiểm thử, build và đẩy `dist/` lên nhánh `gh-pages`.
