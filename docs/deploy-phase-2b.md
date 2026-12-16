# Triển khai Giai đoạn 2b

Áp dụng migration và Edge Functions trên cùng dự án Supabase mà bản production đang trỏ tới. Deploy giao diện mới lên Vercel trước khi cấp quyền admin lần đầu.

## 1. Cập nhật database

1. Xác nhận migration Giai đoạn 1 và Giai đoạn 2 đã được áp dụng.
2. Nếu dự án trước đây chạy migration qua Dashboard, mở Supabase **SQL Editor → New query**. Dán toàn bộ [202612020002_admin_access.sql](../supabase/migrations/202612020002_admin_access.sql), rồi chọn **Run** một lần. Làm tương tự với [202612030001_reset_password_guard.sql](../supabase/migrations/202612030001_reset_password_guard.sql) và áp dụng migration này trước khi deploy lại các Edge Function. Nếu dự án quản lý migration bằng CLI, dùng `supabase db push --dry-run` và kiểm tra danh sách trước khi chạy `supabase db push`. [Tài liệu migration Supabase](https://supabase.com/docs/guides/deployment/database-migrations)
3. Trong **Authentication → Users**, xác nhận tài khoản sẽ làm admin đã tồn tại và đang hoạt động. Nếu cần tạo thêm tài khoản, thực hiện trước khi tắt đăng ký công khai. Migration thêm role mặc định cho cả tài khoản hiện có và tài khoản đăng ký sau này.

## 2. Kiểm tra secrets và triển khai năm Edge Functions

Cài [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) và chạy tại thư mục gốc. Lấy **Project Ref** trong trang cài đặt của dự án Supabase.

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
```

Trên Supabase Hosted, Edge Runtime cung cấp sẵn `SUPABASE_URL`, `SUPABASE_ANON_KEY` và `SUPABASE_SERVICE_ROLE_KEY`. Các hàm đọc chúng bằng biến môi trường server. Vercel tiếp tục dùng `VITE_SUPABASE_URL` và anon key hoặc publishable key hiện tại. Giữ key `service_role` trong môi trường Edge Runtime và chỉ dùng key công khai cho biến `VITE_*`. [Secrets của Edge Functions](https://supabase.com/docs/guides/functions/secrets)

Nếu chạy Supabase tự quản lý, cấu hình ba biến trên trong môi trường Edge Runtime của instance đó. Với các secret tùy chỉnh, dùng **Edge Functions → Secrets** trong Dashboard hoặc `supabase secrets set --env-file <tệp-secrets-cục-bộ>`. Dự án này dùng ba biến đã có sẵn trên Hosted. Kiểm tra dự án CLI đang liên kết bằng `supabase functions list`.

Triển khai các hàm và thư mục dùng chung bằng CLI. [Triển khai Edge Functions](https://supabase.com/docs/guides/functions/deploy)

```sh
supabase functions deploy admin-invite-user
supabase functions deploy admin-set-role
supabase functions deploy admin-set-active
supabase functions deploy admin-reset-password
supabase functions deploy admin-delete-user
supabase functions list
```

Các hàm yêu cầu phiên đăng nhập JWT. Sau khi xác thực JWT qua Supabase Auth, mỗi hàm kiểm tra vai trò admin đang hoạt động và phiên còn hiệu lực. Các thao tác thay đổi quyền dùng RPC chỉ cấp cho `service_role`.

## 3. Cấu hình email và đăng ký

1. Trong **Authentication → URL Configuration**, đặt **Site URL** thành tên miền HTTPS production của ứng dụng. Thêm các URL phát triển hoặc preview được phép nhận link nếu cần. Lời mời và email đặt lại mật khẩu mặc định quay về Site URL. [Cấu hình Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
2. Kiểm tra nhà cung cấp gửi thư. Khi gửi lời mời và email đặt lại mật khẩu cho người dùng thật, cấu hình SMTP của dự án. [Custom SMTP của Supabase](https://supabase.com/docs/guides/auth/auth-smtp)
3. Để chỉ cấp tài khoản qua lời mời, vào **Authentication → Sign In / Providers → User Signups** và tắt **Allow new users to sign up**. Nếu muốn cho phép tự đăng ký, bật lại tùy chọn này. Tài khoản tự đăng ký luôn có role `user`. [Cài đặt đăng ký Supabase](https://supabase.com/docs/guides/auth/general-configuration)
4. Khi người dùng bấm link mời hoặc link đặt lại mật khẩu, màn hình **Đặt mật khẩu** mở sau khi phiên được xác thực.

## 4. Deploy ứng dụng và cấp quyền admin đầu tiên

1. Commit mã và bốn font Tinos rồi push vào nhánh production của dự án Vercel. Khi deployment chuyển sang **Ready**, mở tên miền production và xác nhận màn hình Bảng kê có hai định dạng tải xuống. Bản mới lọc theo chủ sở hữu trong các màn hình cá nhân của admin.
2. Trong **SQL Editor**, mở [make-first-admin.sql](make-first-admin.sql), thay `DIEN_EMAIL_ADMIN_VAO_DAY` bằng email tài khoản đã chọn, rồi chạy. Truy vấn này dành cho lần tạo admin đầu tiên. **Bước này bắt buộc:** migration chỉ gán vai trò `user` cho mọi tài khoản hiện có, nên cho đến khi chạy truy vấn này sẽ không ai dùng được màn hình Quản trị và các Edge Function `admin-*` đều trả 403.
3. Kiểm tra `public.user_roles` có dòng của tài khoản đó với `role = 'admin'` và `is_active = true`. Đăng nhập lại vào bản production mới rồi chạy [kiểm tra phân quyền](rls-checklist.md) với tài khoản thử.

Khi chọn **Giữ lại dữ liệu**, ứng dụng dùng soft delete của Supabase Auth để đóng tài khoản vĩnh viễn. Hóa đơn, xe, bảng kê, hồ sơ và XML gốc vẫn giữ chủ sở hữu cũ và quản trị viên truy cập được trong **Quản trị → Dữ liệu**. Khi chọn **Xóa luôn toàn bộ dữ liệu**, ứng dụng xóa XML trong phân vùng của tài khoản ở bucket `invoice-files` trước khi xóa Auth để database xóa các dòng liên quan. Nhật ký quản trị giữ lại UUID và chi tiết thao tác. Nếu xóa bị gián đoạn, dùng **Tiếp tục xóa** trong danh sách. [Xóa tài khoản trên Supabase Auth](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser)
