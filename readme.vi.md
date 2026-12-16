# Hóa đơn xăng

[English](./README.md) | **Tiếng Việt**

Ứng dụng PWA tiếng Việt để theo dõi hóa đơn xăng theo xe. Bạn có thể dùng cùng một tài khoản Supabase để truy cập dữ liệu trên điện thoại và máy tính.

- Nhập hóa đơn Petrolimex từ XML hoặc nhập tay, quản lý xe và xuất tổng hợp lượng xăng, chi phí theo tháng sang CSV.
- Lập bảng kê chứng từ và bảng kê khai theo xe và khoảng ngày. Có thể lưu bảng kê khai và tải cả hai loại bảng kê dưới dạng Word (.docx) hoặc PDF.
- Quản trị viên có thể mời người dùng, đổi vai trò, khóa và mở khóa tài khoản, gửi email đặt lại mật khẩu, xóa tài khoản, quản lý dữ liệu người dùng và xem nhật ký thao tác.

## 1. Chuẩn bị Supabase

1. Với dự án Supabase mới, áp dụng các migration theo thứ tự dưới đây. Trong **SQL Editor → New query**, dán toàn bộ nội dung từng tệp và chạy một lần trước khi chuyển sang tệp tiếp theo.
   1. [Hóa đơn, xe và lưu trữ XML](supabase/migrations/202612010001_fuel_invoices.sql)
   2. [Bảng kê và hồ sơ lái xe](supabase/migrations/202612020001_statements.sql)
   3. [Vai trò tài khoản, phân quyền và nhật ký quản trị](supabase/migrations/202612020002_admin_access.sql)
   4. [Chặn đặt lại mật khẩu cho tài khoản bị khóa hoặc đang xóa](supabase/migrations/202612030001_reset_password_guard.sql)
2. Trong **Table Editor**, kiểm tra rằng các bảng do migration tạo đã bật bảo mật theo hàng (RLS). Trong **Storage**, kiểm tra bucket `invoice-files` ở chế độ **Private**.
3. Bật phương thức **Email** trong **Authentication → Sign In / Providers**. Nếu bật xác nhận email, người đăng ký cần mở liên kết trong hộp thư trước lần đăng nhập đầu tiên. Kiểm tra cấu hình gửi email của dự án nếu dùng tài khoản bên ngoài nhóm Supabase.
4. Trong **Authentication → URL Configuration**, thêm `http://localhost:5173` vào **Redirect URLs**. Có thể dùng địa chỉ này làm **Site URL** khi chạy thử. Khi triển khai, đổi **Site URL** sang tên miền HTTPS của ứng dụng và thêm tên miền đó vào **Redirect URLs**. [Hướng dẫn cấu hình URL của Supabase](https://supabase.com/docs/guides/auth/redirect-urls)
5. Trong **Connect** hoặc **Project Settings → API Keys**, lấy **Project URL** và **Publishable key** (hoặc **anon** của dự án dùng khóa cũ). Dùng đúng hai giá trị của cùng một dự án. Mọi biến `VITE_*` được đưa vào mã trình duyệt, vì vậy khóa secret và `service_role` chỉ dành cho máy chủ. [Hướng dẫn Supabase cho React](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs)
6. Với dự án hiện có, chỉ áp dụng các migration còn thiếu. Triển khai năm Edge Functions quản trị và cấu hình email mời, đặt lại mật khẩu theo hướng dẫn. Cấp quyền quản trị viên đầu tiên sau khi triển khai bản ứng dụng mới. Bước này bắt buộc: cho đến khi chạy, không tài khoản nào là quản trị viên và mọi Edge Function quản trị đều trả 403. [Hướng dẫn triển khai giai đoạn 2b](docs/deploy-phase-2b.md)

## 2. Chạy trên máy tính

Dùng Node.js 24 và npm. Từ thư mục dự án:

```sh
npm ci
cp -n .env.example .env
```

Mở `.env` và điền hai dòng bên dưới bằng giá trị ở bước 1. Lệnh `cp -n` giữ lại tệp hiện có. Nếu tệp hiện đang rỗng, thêm cả hai dòng.

```dotenv
VITE_SUPABASE_URL=<Project URL>
VITE_SUPABASE_ANON_KEY=<Publishable key hoặc anon>
```

Chạy `npm run dev` rồi mở địa chỉ **Local** Vite in trong terminal, thường là `http://localhost:5173`. Khởi động lại Vite sau mỗi lần sửa `.env`. Nếu dự án cho phép đăng ký công khai, chọn **Đăng ký** và xác nhận email nếu được yêu cầu. Nếu dự án chỉ cấp tài khoản qua lời mời, mở liên kết mời để đặt mật khẩu trước khi đăng nhập. Tài khoản được mời vẫn thấy màn hình đặt mật khẩu, kể cả sau khi tải lại trang, cho đến khi lưu mật khẩu; tài khoản được mời trước thay đổi này sẽ được yêu cầu đặt thêm một lần.

Để kiểm tra bản production và PWA trên máy tính:

```sh
npm run lint
npm run test
npm run build
npm run preview
```

Mở địa chỉ preview Vite in ra, thường là `http://localhost:4173`. Service worker được tạo khi build. Sau lần mở trực tuyến đầu tiên, giao diện có thể mở lại khi mất mạng. Các thao tác tải, sửa và lưu dữ liệu cần kết nối. Trên điện thoại, dùng địa chỉ HTTPS của bản triển khai để kiểm tra cài PWA.

## 3. Triển khai lên Vercel

1. Đưa mã nguồn vào một kho Git riêng tư nếu dùng cách nhập dự án từ Git. Tệp trong `samples/` là hóa đơn thật. Vite chỉ đưa giao diện và nội dung `public/` vào `dist/`.
2. Trong Vercel, chọn **Add New → Project**, nhập kho và chọn thư mục gốc chứa `package.json`. Chọn preset **Vite**, Node.js **24.x**, lệnh cài **npm ci**, lệnh build **npm run build** và thư mục đầu ra **dist**.
3. Dùng nhánh `Enviroment` cho **Preview** và cấu hình `main` làm nhánh **Production**. Đặt `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` cho cả hai môi trường bằng URL và khóa công khai của dự án Supabase tương ứng.
4. Chọn **Deploy**, lấy tên miền HTTPS, rồi cập nhật **Site URL** và **Redirect URLs** bên Supabase. Mở trực tiếp `/hoa-don` và tải lại trang để kiểm tra định tuyến. Tệp `vercel.json` đưa các đường dẫn giao diện về `index.html`. Khi đổi biến môi trường trên Vercel, triển khai lại để Vite build với giá trị mới. [Tài liệu Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite)
5. Mở cùng tên miền trên điện thoại. Trên Android, nút **Thêm vào màn hình chính** xuất hiện khi trình duyệt hỗ trợ lời nhắc cài đặt. Trên iOS, nút này hướng dẫn dùng **Chia sẻ → Thêm vào MH chính** trong Safari.
6. Với các lần phát hành tiếp theo, kiểm thử thay đổi trên **Preview**. Trước khi merge `Enviroment` vào `main`, xác nhận dự án Supabase của **Production** đã có các migration và Edge Functions quản trị cần thiết. [Hướng dẫn triển khai giai đoạn 2b](docs/deploy-phase-2b.md)

## 4. Nghiệm thu hóa đơn, bảng kê và phân quyền

1. Trên máy tính, mở **Thêm hóa đơn → Nhập từ XML** và chọn [tệp hóa đơn giả lập](tests/fixtures/invoice-demo.xml) ngày **15/10/2026**. Kiểm tra bản xem trước rồi nhấn **Xác nhận lưu**.
2. Chọn **Xem danh sách tháng đã nhập** hoặc chọn tháng **10/2026**. Kiểm tra xe **DEMO-01**, hóa đơn **K26DEMO / 100001**, **20 lít**, **25.000 đồng/lít**, **500.000 đồng**.
3. Tải lại tệp và xác nhận. Kết quả của lượt nhập phải là **đã lưu 0, bỏ qua 1 hóa đơn trùng**.
4. Trên điện thoại, đăng nhập cùng tài khoản và chọn tháng **10/2026**. Nhập tay một hóa đơn ngày **20/10/2026** cho cùng xe với **2 lít**, **đơn giá 30.000 đồng/lít**. Có thể bỏ trống ký hiệu, số hóa đơn và mã tra cứu.
5. Tải lại trang trên máy tính. Nếu tài khoản chỉ có hai hóa đơn vừa thử, **Tổng hợp** của xe trong tháng phải là **2 hóa đơn, 22 lít, 560.000 đồng**. Nhấn **Xuất CSV**. Tệp có BOM UTF-8 và dấu chấm phẩy giữa các cột. Nếu Excel hỏi dấu phân cách, chọn dấu chấm phẩy.
6. Kiểm tra **Sửa hóa đơn** trên bản nhập tay, **Đổi xe** trên bản XML và bước xác nhận trước khi xóa. Trong **Quản lý xe**, có thể đổi tên hiển thị và xem số hóa đơn sẽ chuyển trước khi gộp hai xe.
7. Trong **Cài đặt → Hồ sơ lập bảng kê**, lưu tên lái xe và tên công ty giả lập. Trong **Bảng kê**, chọn xe **DEMO-01**, kỳ từ **01/10/2026 đến 31/10/2026**, rồi nhấn **Mở kỳ**. Nếu chỉ có hai hóa đơn vừa thử, **Bảng kê chứng từ** phải hiện **22 lít** và **560.000 đồng**.
8. Mở **Bảng kê khai**. Nhập số km đầu và cuối kỳ là 1000 và 1100 km, định mức 10 lít/100 km, xăng tồn kỳ trước 0 lít và tồn cuối kỳ 12 lít. Lưu rồi mở lại bảng kê khai. Với mỗi loại bảng kê, lần lượt chọn **Word (.docx)** và **PDF** trong **Định dạng tải xuống**, rồi nhấn **Tải xuống** cho từng định dạng. Mở các tệp để đối chiếu xe, kỳ và số liệu.
9. Đăng nhập bằng một tài khoản thường khác và kiểm tra tài khoản đó chỉ thấy dữ liệu và XML của mình. Đăng nhập bằng tài khoản quản trị viên, vào **Quản trị → Dữ liệu**, chọn một người dùng và kiểm tra dữ liệu tương ứng. Các màn hình cá nhân của quản trị viên chỉ hiển thị dữ liệu của chính họ. [Danh sách kiểm tra phân quyền](docs/rls-checklist.md)
10. Kiểm tra cài đặt PWA trên thiết bị thật bằng bản HTTPS.

## Quyết định thiết kế

- Khóa duy nhất `(user_id, symbol, number)` chống trùng cho cả hai nguồn. Nếu thiếu ký hiệu hoặc số khi nhập tay, ứng dụng sinh mã nội bộ riêng cho phần thiếu và ẩn mã đó trên giao diện. XML cùng định danh với một bản nhập tay được tính là trùng.
- Mỗi hàng của `invoices` đại diện cho một hóa đơn. `invoice_items` giữ nguyên thứ tự, đơn vị, số lượng, đơn giá và thành tiền từng dòng. Bản xem trước đánh dấu hóa đơn có đơn vị ngoài lít. Tổng tiền lấy từ `TgTTTBSo`; tổng lít cộng các dòng tính bằng lít. Mẫu số, người bán và mã số thuế cũng được lưu. Ngày được giữ dưới dạng ngày lịch để lọc đúng tháng.
- Parser chỉ đọc dữ liệu hóa đơn. Chữ ký số nằm nguyên trong XML gốc. Lỗi XML được hiển thị theo tệp và trường. Hóa đơn thiếu biển số có thể gán xe ở bản xem trước hoặc đưa vào nhóm **Chưa gán xe**.
- Hàm SQL lưu hóa đơn, các dòng hàng và xe mới trong một giao dịch. Mỗi lượt nhập XML dùng đường dẫn riêng theo tài khoản. Khi mất phản hồi, ứng dụng kiểm tra kết quả trước khi thử lại. Tệp của lượt tải dở quá một ngày và tệp thuộc hóa đơn bị xóa được đưa vào danh sách dọn khi tài khoản trực tuyến trở lại. Tệp được xóa qua Storage API.
- RLS và khóa ngoại theo người dùng bảo vệ quan hệ xe–hóa đơn–dòng hàng. Gộp xe cũng chạy trong một giao dịch. Dữ liệu được đọc lại từ Supabase khi tải lại trang.
- RLS giới hạn tài khoản thường trong phạm vi dữ liệu và tệp XML của chính họ. Thao tác quản trị tài khoản đi qua Edge Functions có xác thực và được ghi vào nhật ký.
- Word và PDF dùng chung dữ liệu bảng kê. Word dùng mẫu trong `templates/`, còn PDF nhúng phông Tinos để hiển thị tiếng Việt. [Giấy phép của bên thứ ba](THIRD_PARTY.md)
- `jsdom` là phụ thuộc phát triển để Vitest chạy cùng mã `DOMParser` với trình duyệt. npm khóa phiên bản trong `package-lock.json`.

## Cấu trúc dự án

| Nhóm                                     | Tệp                                                                                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Khởi tạo và công cụ                      | `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `tailwind.config.js`, `postcss.config.js`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore` |
| Cấu hình và triển khai                   | `.env.example`, `.gitignore`, `.vercelignore`, `vercel.json`, `README.md`                                                                                                                        |
| Giao diện và PWA                         | `index.html`, `src/main.tsx`, `src/style.css`, `src/components/UI.tsx`, `public/icon-192.png`, `public/icon-512.png`                                                                             |
| Màn hình và điều hướng                   | `src/pages/` chứa màn hình đăng nhập, đặt mật khẩu, hóa đơn, xe, bảng kê, cài đặt và quản trị. Các tuyến đường nằm trong `src/main.tsx`.                                                         |
| Dùng chung trong `src/lib/`              | `supabase.ts`, `hooks.ts`, `uuid.ts`                                                                                                                                                             |
| Nghiệp vụ trong `src/features/invoices/` | `api.ts`, `model.ts`, `xml.ts`, `report.ts`, `ManualForm.tsx`, `XmlImport.tsx`, `xml.test.ts`, `report.test.ts`                                                                                  |
| Bảng kê và xuất tệp                      | `src/features/statements/`, `templates/`, `src/assets/fonts/`                                                                                                                                    |
| Quản trị tài khoản                       | `src/features/admin/`, `supabase/functions/`, `supabase/config.toml`                                                                                                                             |
| Cơ sở dữ liệu và chính sách Supabase     | `supabase/migrations/`                                                                                                                                                                           |

Sau khi build, manifest, service worker và các tệp phát hành nằm trong `dist/`.
