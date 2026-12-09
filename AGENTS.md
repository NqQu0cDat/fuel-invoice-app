# Repository Guidelines

## Project structure

This React 18 and TypeScript PWA tracks fuel invoices by vehicle. Routes start in `src/main.tsx`. Put screens in `src/pages/`, shared UI in `src/components/`, and Supabase client setup and shared hooks in `src/lib/`.

Keep invoice behavior in `src/features/invoices/`. Use `xml.ts` for TT78 parsing, `api.ts` for persistence, and `report.ts` for monthly totals and CSV export. PWA icons live in `public/`. Add database changes as new SQL files in `supabase/migrations/`, following the existing timestamped naming pattern.

## Development commands

Use Node.js 24 and npm. Run these commands from the repository root.

| Command           | Purpose                                                         |
| ----------------- | --------------------------------------------------------------- |
| `npm ci`          | Install versions pinned in the lockfile.                        |
| `npm run dev`     | Start the Vite development server.                              |
| `npm run lint`    | Check TypeScript and React hooks with ESLint.                   |
| `npm test`        | Run the Vitest suite once.                                      |
| `npm run build`   | Type-check and build the production PWA in `dist/`.             |
| `npm run preview` | Serve the production build for offline and installation checks. |

## Coding and testing

Use strict TypeScript, two-space indentation, single quotes, trailing commas, and semicolon-free statements. Use PascalCase for React components and camelCase for functions and hooks. Write identifiers and comments in English and user-facing text in Vietnamese. Format edited files with Prettier, for example `npx prettier --write src/features/invoices/xml.ts`.

Place unit tests beside their modules as `*.test.ts`. Vitest uses jsdom so parser tests exercise `DOMParser`. Use `tests/fixtures/invoice-demo.xml` for reproducible tests. When changing aggregation, verify that a multi-line invoice counts once and only liter-based quantities contribute to total liters. Run lint, tests, and build before submitting.

## Configuration and privacy

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in a local `.env` using the project URL and publishable key. Keep real invoices and lookup codes in the ignored `samples/` directory. Preserve user-scoped database and Storage policies when changing persistence.

## Documentation

After making any project change, update `README.md` and `readme.vi.md` together as part of the same change. Keep both versions aligned with the current behavior, usage, configuration, and deployment workflow.

## Commits and pull requests

Keep commits focused. Recent subjects start with a Vietnamese action verb such as “Thêm” or “Tạo”. In a pull request, describe the behavior change, link the related issue if present, and list checks run. For UI changes, include a 375 px screenshot with synthetic data.
