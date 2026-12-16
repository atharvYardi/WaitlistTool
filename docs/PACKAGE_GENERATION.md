# Waitlist package (`.pkg`) generation

The app can emit **`ss_Aff_WaitList_Bulk_Import_{property}_Case{id}.pkg`** alongside the eight `ETL_*.CSV` files. The package runs SQL `INSERT` statements in one transaction as an alternative to importing every row through Voyager ETL Import.

## Inputs

- The same eight CSV files produced by **Create ETL CSV Files** (see root `README.md`).
- Package metadata from the UI: Case ID, Created By, optional Client ID and Client Name.

## Behavior (summary)

- **Residential tenants:** Rows in `ETL_Residential_ResTenants.CSV` are not applied inside the package; the generated notes explain that tenants must be imported separately if needed.
- **New vs existing prospects:** `ETL_Residential_ResProspects.CSV` data rows are emitted only for new guests (no Voyager prospect code on the import row). Existing guests are linked via `Prospect_Code` on waitlist CSVs.
- **Preferences:** Master, property, and prospect preference ETLs are mapped to Voyager tables when those CSVs are present (see `package-generation-mappings.ts`).
- **Import order:** Affordable waitlist sections follow Voyager ETL2 waitlist object order used by the generator (preferences → property preferences → prospects → waitlist prospect → prospect preferences → prospect properties → dates). Details live in `package-generation.service.ts`.

## Implementation files

| Area | Location |
|------|----------|
| SQL generation | `src/app/services/package-generation.service.ts` |
| Column / lookup maps | `src/app/services/package-generation-mappings.ts` |
| Unit tests | `src/app/services/package-generation.service.spec.ts` |
| UI + orchestration | `src/app/services/waitlist-state.service.ts`, Create ETL step |

## Local database discovery

Do **not** commit database credentials, MCP configuration, or schema dumps to git. Use your organization’s approved Voyager QA environment and internal tooling for schema verification.