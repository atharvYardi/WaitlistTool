# Affordable Waiting List ETL Tool (Angular)

Browser-based waitlist import, validation, and ETL CSV generation. All behavior lives in this Angular application (`src/app`).

## Prerequisites

- Node.js 20+ (22 LTS recommended)
- npm 10+
- Access to your organization's npm registry for `yardi-angular-framework-bootstrap` (copy `.npmrc.example` → `.npmrc` and configure locally; **do not commit** `.npmrc`)

## Before pushing to GitHub

This application uses **Yardi proprietary UI packages**, **Voyager-oriented ETL/SQL behavior**, and **Yardi branding** in `public/assets`. Only push to a **company-approved** repository (typically private). Do not publish to a personal or public GitHub repo unless Legal and your manager have explicitly approved it.

## Running the application

From the repository root:

```bash
npm install
npm start
```

Open http://localhost:4200 in your browser.

## Build

```bash
npm run build
```

Production output: `dist/waitlist-app/browser/`.

## Desktop app (Windows portable `.exe`)

Packaged with **Electron** so you can share one file; recipients run it locally without `npm start`.

**Build machine:** Node.js + npm required. **Recipients:** only the `.exe`.

```bash
npm install
npm run electron:dist
```

**Output:** `release/Waitlist ETL Tool-0.0.0-portable.exe` (version comes from `package.json`).

- Routing uses **hashes** (`#/instructions`, `#/waitlist-data`, …) so the app works from `file://` inside Electron. Local dev: `http://localhost:4200/#/instructions`.
- Smoke test without packaging: `npm run electron:dev`.

## Application structure

| Feature | Route | Description |
|---|---|---|
| Instructions | `/instructions` | Usage guide and validation rules |
| Waitlist data | `/waitlist-data` | Sub-tabs **Applicants** (86-column grid with an always-blank entry row, Excel paste, "Load from Excel") and **Preferences** (property preference codes and weights). Old `/import-data`, `/review-data` and `/preferences` URLs redirect here. |
| Validation & ETL | `/validation-etl` | Import settings, verify data, create ETL CSV files. When verification finds exactly-midnight times, the Results Log offers the one-click fix. |
| Summary | `/summary` | Validation and ETL operation log |

## Workflow

1. Enter preference codes on **Preferences**
2. Enter or paste waitlist data on **Import Data** (use **Add property** for multiple properties)
3. Configure import settings on **Validation & ETL**
4. **Verify Data** (step 1)
5. **Create ETL CSV Files** (step 2) — choose an output folder in Chrome or Edge

## Generated CSV files

- ETL_Residential_ResProspects.CSV
- ETL_Residential_ResTenants.CSV
- ETL_Affordable_WaitlistProspect.CSV
- ETL_Affordable_WaitlistProspectProperty.CSV
- ETL_Affordable_WaitlistDate.CSV
- ETL_Affordable_WaitlistProspectPreference.CSV
- ETL_Affordable_WaitlistPropertyPreference.CSV
- ETL_Affordable_WaitlistPreference.CSV

## Business logic (TypeScript)

- `src/app/services/validation.service.ts` — validation rules
- `src/app/services/etl.service.ts` — CSV generation
- `src/app/services/waitlist-state.service.ts` — application state and workflows

Legacy Excel/VBA/Python analysis artifacts are not part of this repository; the Angular app is the source of truth.

## Package (.pkg) generation — bulk alternative to ETL Import

For large loads, Step 3 can emit **`ss_Aff_WaitList_Bulk_Import_{property}_Case{id}.pkg`** (SQL `INSERT`s in one transaction) instead of running all rows through Voyager ETL Import.

| Topic | ETL Import (Voyager) | This app `.pkg` |
|--------|----------------------|-----------------|
| **Engine** | `YSI.ETL2.*` per row, `ValidateData` → dataclass `Post()` | Direct SQL inserts |
| **Order** | Voyager ETL2 import order for waitlist objects | Generator order documented in `package-generation.service.ts` |
| **ResTenants** | `ETL_Residential_ResTenants.CSV` → `tenant` / `person` | **Not in SQL** — run ETL Import for tenants or import separately if rows have move-in |
| **ForeignDb** | Sets `hForeignDb` / `sExtReference` on all objects | Prospects/WL use `sExtReference` only (no ForeignDb column) |
| **8 CSV files** | All consumed | 4 required + 3 preference optional + tenants optional (documented in pkg notes if present) |

Details: [docs/PACKAGE_GENERATION.md](docs/PACKAGE_GENERATION.md). Implementation: `src/app/services/package-generation.service.ts`.
