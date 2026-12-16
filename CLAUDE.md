# CLAUDE.md

Tệp này hướng dẫn Claude Code khi làm việc trong repo này. Các quy ước chung (cấu trúc thư mục, lệnh, phong cách code, commit/PR) nằm trong [AGENTS.md](AGENTS.md); tệp này không lặp lại mà bổ sung bức tranh kiến trúc và các ràng buộc dễ sai.

## Ngôn ngữ giao tiếp

- Luôn giải thích, phân tích và phản hồi bằng tiếng Việt tự nhiên, rõ ràng.
- Viết comment giải thích logic phức tạp trong code bằng tiếng Việt (giữ tên biến, hàm, từ khóa kỹ thuật bằng tiếng Anh chuẩn).
- Không dịch tên file, đường dẫn, mã lỗi hoặc tên lệnh shell sang tiếng Việt.
- /code-review cũng phải trả lời bằng tiếng Việt

> Lưu ý: AGENTS.md yêu cầu comment bằng tiếng Anh, còn bộ quy tắc trên yêu cầu comment logic phức tạp bằng tiếng Việt. Với code mới hoặc code được sửa, ưu tiên quy tắc ở tệp này; không viết lại comment cũ nếu không cần. Chuỗi hiển thị cho người dùng luôn là tiếng Việt.

## Tổng quan

PWA React 18 + TypeScript (Vite, Tailwind, `vite-plugin-pwa`) theo dõi hóa đơn xăng theo xe, lập bảng kê và xuất Word/PDF. Backend là Supabase (Postgres + RLS, Storage bucket `invoice-files`, Edge Functions chạy Deno). Triển khai trên Vercel.

## Lệnh thường dùng

Dùng Node.js 24 và npm, chạy ở thư mục gốc: `npm run dev`, `npm run lint`, `npm test`, `npm run build` (gồm `tsc --noEmit`), `npm run preview`. Chạy một tệp test: `npx vitest run src/features/invoices/xml.test.ts`. Định dạng: `npx prettier --write <file>`.

Trước khi báo hoàn thành: chạy lint, test và build. Cả ba hiện đều pass.

## Kiến trúc

- **Định tuyến và phiên đăng nhập** ở [src/main.tsx](src/main.tsx): `App` → `AccountGate` (tải vai trò qua `getAccountRole`, kiểm tra `accessStatus`; tài khoản bị khóa/hết hạn sẽ bị đăng xuất cục bộ) → `Workspace` (sidebar + các route). Route `/admin` chỉ cho `role === 'admin'`. Luồng mời người dùng/đặt lại mật khẩu đi qua `PasswordSetup`.
- **`src/features/<tên>/`** chứa logic theo miền, mỗi miền tách `model.ts` (kiểu + hàm thuần), `api.ts` (gọi Supabase), và UI:
  - `invoices/`: `xml.ts` parse TT78 bằng `DOMParser`; `report.ts` tổng hợp theo xe và CSV (chống CSV injection); `api.ts` lưu hóa đơn và dọn Storage.
  - `statements/`: bảng kê khai/chứng từ; `word.ts`/`export.ts` điền mẫu `templates/*.docx` bằng docxtemplater + pizzip; `pdf.ts`/`pdfLayout.ts` dùng pdfmake với font Tinos trong `src/assets/fonts/`.
  - `admin/`: quản lý tài khoản, nhật ký kiểm toán.
- **`src/lib/supabase.ts`**: `client` là `null` nếu thiếu `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`; luôn gọi qua `db()` (ném `UserError` tiếng Việt). `fetchPages` phân trang 250 dòng. `message()` ánh xạ mã lỗi Postgres sang thông báo cho người dùng.
- **`supabase/`**: migration có dấu thời gian (không sửa file đã áp dụng, thêm file mới), 5 Edge Function `admin-*` dùng chung `_shared/admin.ts`.

## Ràng buộc nghiệp vụ dễ sai

- **Tổng hợp**: hóa đơn nhiều dòng chỉ đếm một lần; chỉ dòng có đơn vị là lít mới cộng vào tổng lít (danh sách đơn vị lít nằm ở cả `isLiter` trong `model.ts` và hàm SQL `save_invoice_for`, phải giữ đồng bộ). Số lít cộng theo phần nghìn để tránh sai số float.
- **Lưu hóa đơn** luôn qua RPC `save_invoice_for` (security invoker, khóa advisory theo tài khoản/ký hiệu/số). Hóa đơn XML cần `invoice_file_tasks` + tệp đã upload trước; hóa đơn nhập tay mới được sửa. `symbol`/`number` bắt đầu bằng `~` là giá trị dành riêng.
- **Phân quyền**: RLS dùng `is_admin()` / `is_active_user()` (kiểm tra cả phiên còn sống trong `auth.sessions`). Giữ chính sách theo người dùng ở bảng và Storage khi đổi persistence; xem [docs/rls-checklist.md](docs/rls-checklist.md). Luôn còn ít nhất một admin hoạt động (trigger `guard_active_admin`), mọi thay đổi quyền tuần tự hóa bằng khóa advisory `86274351319201`.
- **Edge Function admin**: xác thực bearer token, kiểm tra `is_admin()`, validate bằng zod, thao tác bằng service role và ghi `admin_audit_log` (kể cả khi thất bại). Xóa người dùng có hai chế độ `keep`/`purge`, có thể chạy lại để tiếp tục.
- **Số học bảng kê** dùng làm tròn phần nghìn và BigInt (`calculateUsage`); không thay bằng phép nhân float.

## Quyền riêng tư và cấu hình

- Hóa đơn thật và mã tra cứu chỉ để trong thư mục `samples/` (đã gitignore). `npm test` còn chạy `samples/original.test.ts` nếu tệp đó tồn tại trên máy; bản clone sạch sẽ bỏ qua.
- Không đưa email, khóa hay dữ liệu thật vào tệp được commit. [docs/make-first-admin.sql](docs/make-first-admin.sql) phải giữ placeholder `DIEN_EMAIL_ADMIN_VAO_DAY`.
- Biến môi trường cục bộ nằm trong `.env` (mẫu: `.env.example`). Service role key chỉ tồn tại trong Edge Function, không bao giờ vào code client.

## Tài liệu

Khi đổi hành vi, cách dùng, cấu hình hoặc quy trình triển khai, cập nhật đồng thời `README.md` và `readme.vi.md`. Các tệp `AGENTS.md`/`AGENTS.vi.md` và tệp này cũng cần giữ nhất quán nếu quy ước thay đổi.
