# Hướng dẫn đóng góp cho dự án

## Cấu trúc dự án

Ứng dụng PWA dùng React 18 và TypeScript để quản lý hóa đơn xăng theo xe. Các tuyến đường được khai báo trong `src/main.tsx`. Đặt màn hình trong `src/pages/`, thành phần giao diện dùng chung trong `src/components/`, cấu hình Supabase client và các hook dùng chung trong `src/lib/`.

Tập trung phần xử lý nghiệp vụ hóa đơn trong `src/features/invoices/`. Dùng `xml.ts` để đọc XML theo chuẩn TT78, `api.ts` để đọc và ghi dữ liệu, và `report.ts` để tổng hợp theo tháng và xuất CSV. Biểu tượng PWA nằm trong `public/`. Khi thay đổi cơ sở dữ liệu, thêm tệp SQL mới vào `supabase/migrations/` và đặt tên với tiền tố thời gian theo mẫu hiện có.

## Lệnh phát triển

Dùng Node.js 24 và npm. Chạy các lệnh sau từ thư mục gốc của dự án.

| Lệnh              | Mục đích                                                                            |
| ----------------- | ----------------------------------------------------------------------------------- |
| `npm ci`          | Cài các gói theo đúng phiên bản đã khóa trong `package-lock.json`.                  |
| `npm run dev`     | Khởi động máy chủ phát triển Vite.                                                  |
| `npm run lint`    | Kiểm tra mã TypeScript và cách dùng React hook bằng ESLint.                         |
| `npm test`        | Chạy bộ kiểm thử Vitest một lần.                                                    |
| `npm run build`   | Kiểm tra kiểu dữ liệu và tạo bản phát hành PWA trong `dist/`.                       |
| `npm run preview` | Chạy bản phát hành trên máy để kiểm tra chế độ ngoại tuyến và khả năng cài đặt PWA. |

## Viết mã và kiểm thử

Bật chế độ nghiêm ngặt của TypeScript. Thụt lề bằng hai dấu cách, dùng dấu nháy đơn, thêm dấu phẩy cuối danh sách và bỏ dấu chấm phẩy cuối câu lệnh. Đặt tên thành phần React theo PascalCase, tên hàm và hook theo camelCase. Viết tên định danh và chú thích bằng tiếng Anh, nội dung hiển thị cho người dùng bằng tiếng Việt. Định dạng các tệp đã sửa bằng Prettier, ví dụ `npx prettier --write src/features/invoices/xml.ts`.

Đặt tệp kiểm thử đơn vị cạnh mô-đun tương ứng và đặt tên theo mẫu `*.test.ts`. Vitest dùng jsdom để kiểm thử bộ đọc XML bằng `DOMParser`. Dùng `tests/fixtures/invoice-demo.xml` để có thể lặp lại kiểm thử với cùng dữ liệu. Khi sửa phần tổng hợp, kiểm tra rằng mỗi hóa đơn có nhiều dòng hàng chỉ được đếm một lần và tổng lít chỉ cộng các dòng có đơn vị lít. Chạy lint, kiểm thử và build trước khi gửi thay đổi.

## Cấu hình và bảo mật dữ liệu

Trong tệp `.env` trên máy, gán URL dự án Supabase cho `VITE_SUPABASE_URL` và khóa công khai (publishable key) cho `VITE_SUPABASE_ANON_KEY`. Lưu hóa đơn thật và mã tra cứu trong thư mục `samples/` đã được Git bỏ qua. Khi sửa phần lưu dữ liệu, giữ các chính sách giới hạn quyền truy cập cơ sở dữ liệu và Storage theo từng người dùng.

## Tài liệu

Sau mỗi lần chỉnh sửa dự án, cập nhật cả `README.md` và `readme.vi.md` trong cùng đợt thay đổi. Giữ hai bản đồng bộ với cách ứng dụng hoạt động, cách sử dụng, cấu hình và quy trình triển khai hiện tại.

## Commit và pull request

Mỗi commit nên tập trung vào một thay đổi. Các tiêu đề commit gần đây bắt đầu bằng động từ tiếng Việt như “Thêm” hoặc “Tạo”. Trong pull request, mô tả thay đổi về cách ứng dụng hoạt động, đính kèm liên kết đến issue liên quan nếu có và liệt kê các bước kiểm tra đã chạy. Với thay đổi giao diện, đính kèm ảnh chụp ở chiều rộng 375 px với dữ liệu giả lập.
