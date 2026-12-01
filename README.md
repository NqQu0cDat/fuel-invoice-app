# Hóa đơn xăng · Phase 1

**English** | [Tiếng Việt](./readme.vi.md)

A Vietnamese-language app for importing Petrolimex XML invoices, entering fuel purchases manually, managing vehicles, and reviewing monthly fuel costs. Sign in with the same Supabase account to access your records on a phone and a computer. The demo invoice uses synthetic data dated **15 October 2026**. Select **October 2026** to find it after import.

## 1. Set up Supabase

1. Create a Supabase project. In **SQL Editor → New query**, paste the complete [Phase 1 migration](supabase/migrations/202612010001_fuel_invoices.sql) and select **Run** once. The migration runs in a single transaction.
2. In **Table Editor**, verify that the `public` schema contains `vehicles`, `invoices`, `invoice_items`, and `invoice_file_tasks`, with row-level security (RLS) enabled. The last table tracks file cleanup after interrupted uploads or invoice deletions. In **Storage**, verify that the `invoice-files` bucket is **Private**.
3. Enable **Email** in **Authentication → Sign In / Providers**. If email confirmation is enabled, users must follow the link in their inbox before signing in for the first time. Check the project's email delivery settings if users belong to accounts outside your Supabase team.
4. In **Authentication → URL Configuration**, add `http://localhost:5173` to **Redirect URLs**. You can also use it as the **Site URL** during local development. After deploying, set the **Site URL** to the app's HTTPS URL and add it to **Redirect URLs**. [Supabase redirect URL guide](https://supabase.com/docs/guides/auth/redirect-urls)
5. Open **Connect** or **Project Settings → API Keys** and copy the **Project URL** and **Publishable key** from the same project. A legacy **anon** key also works. Vite exposes `VITE_*` values to the browser, so keep secret and `service_role` keys on the server. [Supabase React guide](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs)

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

Run `npm run dev` and open the **Local** URL printed by Vite, usually `http://localhost:5173`. Restart Vite after editing `.env`. Select **Đăng ký** to register, confirm your email if prompted, and sign in.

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
3. Under **Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for **Production**. Add them to **Preview** as well if you use preview deployments.
4. Select **Deploy**, then update the Supabase **Site URL** and **Redirect URLs** with the deployed HTTPS URL. Open `/hoa-don` directly and reload to check routing. The rewrite in `vercel.json` serves `index.html` for app routes. Redeploy after changing environment variables so Vite picks up the new values. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
5. Open the same URL on your phone. On Android, **Thêm vào màn hình chính** appears when the browser offers an installation prompt. On iOS, the button explains how to use **Share → Add to Home Screen** in Safari.

## 4. Verify on two devices

1. On your computer, open **Thêm hóa đơn → Nhập từ XML** and select `tests/fixtures/invoice-demo.xml`. Review the preview and select **Xác nhận lưu** to save.
2. Select **Xem danh sách tháng đã nhập** or choose **October 2026**. Verify that invoice **K26DEMO / 100001** belongs to **DEMO-01** and shows **20 liters** at **VND 25,000 per liter**, totaling **VND 500,000**.
3. Import the same file again. The result should show **0 saved and 1 duplicate skipped**.
4. On your phone, sign in with the same account and select **October 2026**. Enter a manual invoice for the same vehicle dated **20 October 2026**, for **2 liters** at **VND 30,000 per liter**. The symbol, invoice number, and lookup code are optional.
5. Reload on the computer. With only those two invoices, **Tổng hợp** should show **2 invoices, 22 liters, and VND 560,000** for the vehicle that month. Select **Xuất CSV** to export. The file uses UTF-8 with a BOM. If Excel asks for a delimiter, choose the semicolon.
6. Check **Sửa hóa đơn** on a manual entry, **Đổi xe** on an XML invoice, and the confirmation before deletion. In **Quản lý xe**, rename a vehicle or preview how many invoices will move before confirming a merge.
7. Sign in with a different account to verify that invoice lists and XML files are private to their owner. Test PWA installation on a physical device using the HTTPS deployment.

## Design decisions

- The unique key `(user_id, symbol, number)` prevents duplicates across both entry methods. For manual entries, the app generates a hidden internal identifier for each missing part. An XML invoice matching an existing manual entry counts as a duplicate.
- Each row in `invoices` represents one invoice. The `invoice_items` table preserves line order, unit, quantity, unit price, and line amount. The preview flags units other than liters. The payment total comes from `TgTTTBSo`, while fuel volume sums quantities measured in liters. The app also stores the invoice form number, seller, and tax ID. Calendar dates keep invoices in the correct reporting month.
- The parser reads invoice data and leaves the digital signature in the original XML. Validation errors identify the file and field. You can assign a missing vehicle plate in the preview or leave the invoice in **Chưa gán xe**.
- A SQL function saves the invoice, its line items, and any new vehicle in one transaction. Each XML upload uses a separate path under the user's account. If the response is lost, the app checks the result before retrying. Incomplete uploads older than a day and files belonging to deleted invoices are queued for cleanup through the Storage API when the account is back online.
- RLS and user-scoped foreign keys protect the relationships between vehicles, invoices, and line items. Vehicle merges also run in one transaction. Reloading the page fetches current data from Supabase.
- Vitest uses the `jsdom` development dependency to exercise the same `DOMParser` code as the browser. npm pins dependency versions in `package-lock.json`.

## Project files

| Area                                         | Files                                                                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project setup and tooling                    | `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `tailwind.config.js`, `postcss.config.js`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore` |
| Configuration and deployment                 | `.env.example`, `.gitignore`, `.vercelignore`, `vercel.json`, `README.md`                                                                                                                        |
| Interface and PWA                            | `index.html`, `src/main.tsx`, `src/style.css`, `src/components/UI.tsx`, `public/icon-192.png`, `public/icon-512.png`                                                                             |
| Pages in `src/pages/`                        | `Auth.tsx`, `Add.tsx`, `Invoices.tsx`, `Vehicles.tsx`                                                                                                                                            |
| Shared utilities in `src/lib/`               | `supabase.ts`, `hooks.ts`, `uuid.ts`                                                                                                                                                             |
| Invoice features in `src/features/invoices/` | `api.ts`, `model.ts`, `xml.ts`, `report.ts`, `ManualForm.tsx`, `XmlImport.tsx`, `xml.test.ts`, `report.test.ts`                                                                                  |
| Supabase                                     | `supabase/migrations/202612010001_fuel_invoices.sql`                                                                                                                                             |

The production build writes the manifest, service worker, and app assets to `dist/`.
