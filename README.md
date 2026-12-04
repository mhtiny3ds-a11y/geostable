# GeoStable

Phần mềm tạo báo cáo quan trắc hố đào tự động. Nhập số liệu đo (inclinometer, piezometer, lún), phần mềm vẽ biểu đồ, so với ngưỡng cảnh báo và xuất báo cáo ngày/tuần theo mẫu chủ đầu tư.

- Trang giới thiệu: https://mhtiny3ds-a11y.github.io/geostable/
- Ứng dụng: https://mhtiny3ds-a11y.github.io/geostable/app/
- Dùng thử với dữ liệu mẫu: https://mhtiny3ds-a11y.github.io/geostable/app/?demo=1

## Tính năng (MVP)

| Module          | Nội dung                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dự án & điểm đo | Thông tin công trình, giai đoạn thi công, điểm đo INC/PZ/SM, nhập danh sách từ CSV, ảnh mặt bằng và vị trí điểm                                                    |
| Nhập số liệu    | Inclinometer: dán từ Excel hoặc file CSV/TXT của bộ đọc (A0, A180, B0, B180). Piezometer & mốc lún: bảng nhập theo ngày, dán cả cột; nhập CSV hàng loạt nhiều ngày |
| Kiểm tra        | Checksum A0+A180, độ sâu thiếu so với baseline, giá trị nhảy bất thường (> 3σ), trùng thời điểm                                                                    |
| Tính toán       | Chuyển vị tích lũy theo độ sâu (trục A, B, tổng hợp), mực nước piezometer dây rung có hiệu chỉnh nhiệt độ, độ lún, tốc độ/ngày                                     |
| Ngưỡng          | 3 mức Chú ý / Cảnh báo / Báo động theo giá trị và tốc độ; theo loại, nhóm hoặc từng điểm                                                                           |
| Biểu đồ         | Profile đo nghiêng, chuyển vị/mực nước/độ lún theo thời gian kèm mốc thi công, lún theo khoảng cách tới mép hố                                                     |
| Báo cáo         | Báo cáo ngày/tuần: xem trước, nhận xét tự động, duyệt → phát hành (khóa số liệu), xuất Word (.docx) và in PDF                                                      |
| Lưu vết         | Sửa số liệu tạo phiên bản mới, xóa mềm, nhật ký thao tác, xác nhận cảnh báo                                                                                        |

## Công thức và quy ước chuyên môn

- **Inclinometer**: δᵢ = (A0ᵢ − A180ᵢ) / (2k) · L; D(z) = Σ_{zᵢ ≥ z} (δᵢ − δᵢ^baseline), cộng dồn từ đáy ống (coi đáy ống cố định, ống phải cắm vào lớp đất ổn định). Hằng số đầu đo k: 25000 cho đầu đo hệ mét bước 0,5 m, 20000 cho hệ Anh bước 2 ft. Đại lượng so ngưỡng là chuyển vị tổng hợp lớn nhất theo độ sâu √(A² + B²) — thiên về an toàn so với chỉ xét trục A.
- **Checksum** A0 + A180 (và B0 + B180) được so với trung vị dọc ống; độ sâu lệch quá dung sai của dự án bị đánh dấu.
- **Piezometer dây rung**: P = G·(R0 − R1) + K·(T1 − T0) (kPa, dạng tuyến tính, số đọc giảm khi áp lực tăng); cao độ mực nước = cao độ đầu đo + P / 9,81. Ống đo mực nước hở: cao độ mực nước = cao độ miệng ống − độ sâu mực nước. Đại lượng so ngưỡng là thay đổi mực nước so với ban đầu (cả dâng và hạ).
- **Mốc lún**: S = (H₀ − Hₜ) · 1000 (mm), dương = lún.
- **Số liệu ban đầu (baseline)**: lần đo hợp lệ sớm nhất của mỗi điểm. Muốn đổi baseline thì đánh dấu loại các lần đo trước đó.
- **Tốc độ** (đơn vị/ngày): so với lần đo gần nhất cách ≥ ~1 ngày; nếu các lần đo đều trong cùng một ngày thì lấy thay đổi trong ngày, không ngoại suy (tránh khuếch đại sai số đo khi hai lần đo cách nhau vài giờ). Với inclinometer lấy thay đổi lớn nhất theo độ sâu.
- **Ngưỡng kép**: mức cảnh báo là mức cao hơn giữa giá trị tích lũy và tốc độ; Chú ý / Cảnh báo / Báo động mặc định tại 70 % / 85 % / 100 % giá trị cho phép. Giá trị cho phép mặc định chỉ là gợi ý — phải nhập theo hồ sơ thiết kế, đề cương quan trắc được duyệt.

Chưa hỗ trợ: hiệu chỉnh khí áp và hàm hiệu chuẩn đa thức cho piezometer, hiệu chỉnh bias-shift/xoắn ống và chọn điểm cố định ở đỉnh ống cho inclinometer, lún lệch/độ nghiêng công trình lân cận, các loại thiết bị khác (đo lực neo/chống, giãn kế, đo nứt).

Mã nguồn công thức: `src/core/calc.ts`, kiểm thử: `src/core/core.test.ts`.

## Kiến trúc

Ứng dụng tĩnh (React + TypeScript + Vite), chạy hoàn toàn trên trình duyệt để triển khai được trên GitHub Pages:

- Dữ liệu lưu trong IndexedDB của trình duyệt; sao lưu/khôi phục bằng file `.json`.
- Biểu đồ: ECharts. Báo cáo Word: thư viện `docx` (tải khi cần).
- Landing page: `index.html` ở gốc; web app: `app/index.html` (phục vụ tại `/app/`).

Khác với đặc tả đầy đủ (FastAPI + PostgreSQL + worker), bản này chưa có máy chủ nên **chưa có**: đăng nhập nhiều người dùng, đồng bộ giữa các máy, email cảnh báo tự động (thay bằng nút soạn email), link chia sẻ chỉ đọc cho TVGS, tải template Word riêng của chủ đầu tư, đọc trực tiếp file .xlsx (dán từ Excel hoặc lưu CSV).

## Cấu trúc mã nguồn

```
index.html            Trang giới thiệu (landing)
app/index.html        Điểm vào web app (/app/)
src/core/             Lõi nghiệp vụ, hàm thuần, không phụ thuộc giao diện
  types.ts            Mô hình dữ liệu
  calc.ts             Công thức, tốc độ, ngưỡng, tổng hợp
  parse.ts            Đọc số liệu dán từ Excel / CSV
  project.ts          Khởi tạo và chuẩn hóa dữ liệu dự án, bản sao lưu
  charts.ts           Cấu hình biểu đồ
  report.ts, docx.ts  Số liệu báo cáo và xuất Word
  comments.ts         Nhận xét tự động
  sample.ts           Dự án mẫu
src/app/              Giao diện React
  App.tsx, routes.ts  Khung ứng dụng và điều hướng bằng hash
  store.ts            Trạng thái và lưu IndexedDB
  pages/              Mỗi trang một file; pages/entry/ là các tab nhập số liệu
  components/         Thành phần dùng chung
  lib/                Tiện ích trình duyệt (ECharts, ảnh biểu đồ, file)
src/landing/          CSS trang giới thiệu
```

Quy ước: import bằng alias `@/…`; `src/core` không được import từ `src/app` hay React (ESLint kiểm tra); định dạng bằng Prettier; chú thích và giao diện bằng tiếng Việt.

## Phát triển

```bash
npm install
npm run dev        # http://localhost:5173/geostable/
npm run check      # kiểm tra kiểu, ESLint, Prettier và kiểm thử
npm run format     # định dạng lại mã nguồn
npm run build      # xuất ra dist/
```

Mỗi lần đẩy lên `main`, GitHub Actions chạy `npm run check`, build và đẩy `dist/` lên nhánh `gh-pages`. GitHub Pages cần đặt nguồn là nhánh `gh-pages`, thư mục `/ (root)`.
