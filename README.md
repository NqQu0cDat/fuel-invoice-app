# Hóa đơn xăng

**English** | [Tiếng Việt](./readme.vi.md)

A Vietnamese-language PWA for tracking fuel invoices by vehicle. Sign in with the same Supabase account to access your records on a phone and a computer.

- Import Petrolimex XML invoices or enter fuel purchases manually, manage vehicles, and export monthly fuel and cost totals as CSV.
- Create supporting-document registers and fuel declarations for a vehicle and date range. Save declarations and download either document as Word (.docx) or PDF.
- Administrators can invite users, change roles, lock and unlock accounts, send password reset emails, delete accounts, manage user records, and review the audit log.

## 1. Set up Supabase

1. For a new Supabase project, apply the migrations in this order. In **SQL Editor → New query**, paste the complete contents of each file and run it once before moving to the next.
   1. [Fuel invoices, vehicles, and XML storage](supabase/migrations/202612010001_fuel_invoices.sql)
   2. [Statements and driver profiles](supabase/migrations/202612020001_statements.sql)
   3. [Account roles, access policies, and audit log](supabase/migrations/202612020002_admin_access.sql)
   4. [Password reset guard for locked or deleting accounts](supabase/migrations/202612030001_reset_password_guard.sql)
2. In **Table Editor**, verify that row-level security (RLS) is enabled on the tables created by the migrations. In **Storage**, verify that the `invoice-files` bucket is **Private**.
3. Enable **Email** in **Authentication → Sign In / Providers**. If email confirmation is enabled, users must follow the link in their inbox before signing in for the first time. Check the project's email delivery settings if users belong to accounts outside your Supabase team.
4. In **Authentication → URL Configuration**, add `http://localhost:5173` to **Redirect URLs**. You can also use it as the **Site URL** during local development. After deploying, set the **Site URL** to the app's HTTPS URL and add it to **Redirect URLs**. [Supabase redirect URL guide](https://supabase.com/docs/guides/auth/redirect-urls)
5. Open **Connect** or **Project Settings → API Keys** and copy the **Project URL** and **Publishable key** from the same project. A legacy **anon** key also works. Vite exposes `VITE_*` values to the browser, so keep secret and `service_role` keys on the server. [Supabase React guide](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs)
6. For an existing project, apply only pending migrations. Follow the deployment guide to deploy the five admin Edge Functions, configure invitation and password reset emails, and grant the first administrator role after the updated app is deployed. This step is required: until it runs, no account is an administrator and every admin Edge Function returns 403. [Phase 2b deployment guide](docs/deploy-phase-2b.md)

## 2. Run locally

Use Node.js 24 and npm. From the project root, run:

```sh
npm ci
cp -n .env.example .env
```

The copy command preserves an existing `.env`. Open that file and set both values from step 1, adding the lines if the file is empty.

```dotenv
VITE_SUPABASE_URL=<Project URL>
VITE_SUPABASE_ANON_KEY=<Publishable or anon key>
```

Run `npm run dev` and open the **Local** URL printed by Vite, usually `http://localhost:5173`. Restart Vite after editing `.env`. If public sign-ups are enabled, select **Đăng ký** and confirm your email if prompted. For an invite-only project, use the invitation link to set your password before signing in. An invited account keeps showing the password form, even after a reload, until a password is saved; accounts invited before this change are asked once more.

To check the production build and PWA locally, run:

```sh
npm run lint
npm run test
npm run build
npm run preview
```

Open the preview URL printed by Vite, usually `http://localhost:4173`. The build generates the service worker. After the first online visit, the interface can reopen offline. Loading, editing, and saving records require a connection. Use the deployed HTTPS URL to test PWA installation on a phone.

## 3. Deploy to Vercel

1. If importing from Git, use a private repository. Keep real invoices in the ignored `samples/` directory. Vite packages the app and the contents of `public/` into `dist/`.
2. In Vercel, choose **Add New → Project**, import the repository, and select the root directory containing `package.json`. Use the **Vite** preset, Node.js **24.x**, `npm ci` to install, `npm run build` to build, and `dist` as the output directory.
3. Use the `Enviroment` branch for **Preview** and configure `main` as the **Production** branch. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for both environments using the URL and public key for each environment's Supabase project.
4. Select **Deploy**, then update the Supabase **Site URL** and **Redirect URLs** with the deployed HTTPS URL. Open `/hoa-don` directly and reload to check routing. The rewrite in `vercel.json` serves `index.html` for app routes. Redeploy after changing environment variables so Vite picks up the new values. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
5. Open the same URL on your phone. On Android, **Thêm vào màn hình chính** appears when the browser offers an installation prompt. On iOS, the button explains how to use **Share → Add to Home Screen** in Safari.
6. For subsequent releases, verify the changes on **Preview**. Before merging `Enviroment` into `main`, confirm the migrations and admin Edge Functions are ready on the Supabase project used by **Production**. [Phase 2b deployment guide](docs/deploy-phase-2b.md)

## 4. Verify invoices, statements, and access

1. On your computer, open **Thêm hóa đơn → Nhập từ XML** and select the [synthetic invoice fixture](tests/fixtures/invoice-demo.xml), dated **15 October 2026**. Review the preview and select **Xác nhận lưu** to save.
2. Select **Xem danh sách tháng đã nhập** or choose **October 2026**. Verify that invoice **K26DEMO / 100001** belongs to **DEMO-01** and shows **20 liters** at **VND 25,000 per liter**, totaling **VND 500,000**.
3. Import the same file again. The result should show **0 saved and 1 duplicate skipped**.
4. On your phone, sign in with the same account and select **October 2026**. Enter a manual invoice for the same vehicle dated **20 October 2026**, for **2 liters** at **VND 30,000 per liter**. The symbol, invoice number, and lookup code are optional.
5. Reload on the computer. With only those two invoices, **Tổng hợp** should show **2 invoices, 22 liters, and VND 560,000** for the vehicle that month. Select **Xuất CSV** to export. The file uses UTF-8 with a BOM. If Excel asks for a delimiter, choose the semicolon.
6. Check **Sửa hóa đơn** on a manual entry, **Đổi xe** on an XML invoice, and the confirmation before deletion. In **Quản lý xe**, rename a vehicle or preview how many invoices will move before confirming a merge.
7. In **Cài đặt → Hồ sơ lập bảng kê**, save a synthetic driver and company name. In **Bảng kê**, choose **DEMO-01** and the date range **1–31 October 2026**, then select **Mở kỳ**. With only the two demo invoices, **Bảng kê chứng từ** should show **22 liters** and **VND 560,000**.
8. Open **Bảng kê khai**, enter start and end odometer readings (1000 and 1100 km), a rate of 10 liters per 100 km, and opening and closing balances of 0 and 12 liters. Save and reopen the declaration. For each statement type, select **Word (.docx)** and then **PDF** under **Định dạng tải xuống**, selecting **Tải xuống** for each format. Open the files and check the vehicle, date range, and totals.
9. Sign in with a second regular account and verify it can see only its own records and XML files. Sign in as an administrator and open **Quản trị → Dữ liệu**, then select a user and verify the corresponding records appear. The administrator's personal screens still show their own records. [Access control checklist](docs/rls-checklist.md)
10. Test PWA installation on a physical device using the HTTPS deployment.

## Design decisions

- The unique key `(user_id, symbol, number)` prevents duplicates across both entry methods. For manual entries, the app generates a hidden internal identifier for each missing part. An XML invoice matching an existing manual entry counts as a duplicate.
- Each row in `invoices` represents one invoice. The `invoice_items` table preserves line order, unit, quantity, unit price, and line amount. The preview flags units other than liters. The payment total comes from `TgTTTBSo`, while fuel volume sums quantities measured in liters. The app also stores the invoice form number, seller, and tax ID. Calendar dates keep invoices in the correct reporting month.
- The parser reads invoice data and leaves the digital signature in the original XML. Validation errors identify the file and field. You can assign a missing vehicle plate in the preview or leave the invoice in **Chưa gán xe**.
- A SQL function saves the invoice, its line items, and any new vehicle in one transaction. Each XML upload uses a separate path under the user's account. If the response is lost, the app checks the result before retrying. Incomplete uploads older than a day and files belonging to deleted invoices are queued for cleanup through the Storage API when the account is back online.
- RLS and user-scoped foreign keys protect the relationships between vehicles, invoices, and line items. Vehicle merges also run in one transaction. Reloading the page fetches current data from Supabase.
- RLS scopes regular accounts to their own database records and XML files. Administrative account changes use authenticated Edge Functions and are recorded in the audit log.
- Word and PDF exports use the same statement data. Word uses the templates in `templates/`, and PDF embeds Tinos fonts to render Vietnamese text. [Third-party licenses](THIRD_PARTY.md)
- Vitest uses the `jsdom` development dependency to exercise the same `DOMParser` code as the browser. npm pins dependency versions in `package-lock.json`.

## Project files

| Area                                         | Files                                                                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project setup and tooling                    | `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `tailwind.config.js`, `postcss.config.js`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore` |
| Configuration and deployment                 | `.env.example`, `.gitignore`, `.vercelignore`, `vercel.json`, `README.md`                                                                                                                        |
| Interface and PWA                            | `index.html`, `src/main.tsx`, `src/style.css`, `src/components/UI.tsx`, `public/icon-192.png`, `public/icon-512.png`                                                                             |
| Pages and routing                            | `src/pages/` for sign-in, password setup, invoices, vehicles, statements, settings, and administration. Routes are defined in `src/main.tsx`.                                                    |
| Shared utilities in `src/lib/`               | `supabase.ts`, `hooks.ts`, `uuid.ts`                                                                                                                                                             |
| Invoice features in `src/features/invoices/` | `api.ts`, `model.ts`, `xml.ts`, `report.ts`, `ManualForm.tsx`, `XmlImport.tsx`, `xml.test.ts`, `report.test.ts`                                                                                  |
| Statements and exports                       | `src/features/statements/`, `templates/`, `src/assets/fonts/`                                                                                                                                    |
| Account administration                       | `src/features/admin/`, `supabase/functions/`, `supabase/config.toml`                                                                                                                             |
| Supabase schema and access policies          | `supabase/migrations/`                                                                                                                                                                           |

The production build writes the manifest, service worker, and app assets to `dist/`.
