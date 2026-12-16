import { Injectable } from '@angular/core';
import {
  PACKAGE_REQUIRED_ETL_FILES,
  PackageGenerationInput,
  PackageGenerationResult
} from '../models/package-generation.model';
import { parseEtlCsvContent } from '../utils/etl-csv-parse.utils';
import {
  BEDROOM_CHOICE_COLUMNS,
  BEDROOM_MAX,
  BEDROOM_MIN,
  BEDROOM_NOT_SELECTED,
  PROSPECT_ETL_MAP,
  SqlValueKind,
  WL_DATE_ETL_MAP,
  WL_MASTER_PREF_ETL_MAP,
  WL_PROPERTY_PREF_ETL_MAP,
  WL_PROP_ETL_MAP,
  WL_PROSPECT_ETL_MAP,
  WL_PROSPECT_PREF_ETL_MAP
} from './package-generation-mappings';
import { GeneratedCsvFile } from '../models/waitlist.models';
import { joinPackageLines, pkgSectionComment, wrapIfNotExists } from '../utils/pkg-format.utils';

const DEFAULT_CLIENT_ID = '';
const DEFAULT_CLIENT_NAME = '';

@Injectable({ providedIn: 'root' })
export class PackageGenerationService {
  etlRecordFromGeneratedFiles(files: GeneratedCsvFile[]): Record<string, string> {
    const record: Record<string, string> = {};
    for (const file of files) {
      record[file.filename] = file.content;
    }
    return record;
  }

  validateRequiredEtlFiles(etlFiles: Record<string, string>): string[] {
    return PACKAGE_REQUIRED_ETL_FILES.filter(name => !etlFiles[name]?.trim());
  }

  generatePackage(input: PackageGenerationInput): PackageGenerationResult {
    const caseId = input.caseId.trim();
    const createdBy = input.createdBy.trim();
    if (!caseId) throw new Error('Case ID is required.');
    if (!createdBy) throw new Error('Programmer name (Created By) is required.');

    const missing = this.validateRequiredEtlFiles(input.etlFiles);
    if (missing.length) {
      throw new Error('Missing required ETL file(s):\n  ' + missing.join('\n  '));
    }

    const res = parseEtlCsvContent(input.etlFiles['ETL_Residential_ResProspects.CSV']);
    const tenantsCsv = input.etlFiles['ETL_Residential_ResTenants.CSV']?.trim();
    const tenantRows = tenantsCsv ? parseEtlCsvContent(tenantsCsv).rows : [];
    const wl = parseEtlCsvContent(input.etlFiles['ETL_Affordable_WaitlistProspect.CSV']);
    const dates = parseEtlCsvContent(input.etlFiles['ETL_Affordable_WaitlistDate.CSV']);
    const props = parseEtlCsvContent(input.etlFiles['ETL_Affordable_WaitlistProspectProperty.CSV']);

    const primaryProperty = this.resolvePrimaryProperty(res.rows, wl.rows, props.rows);
    this.assertBedroomChoices(wl.rows);

    /**
     * Matches `EtlService.createProspectCsv`: ResProspects **data** lines exist only for **new** guests
     * (import row has no Voyager prospect code). Existing guests are omitted from ResProspects; waitlist CSVs
     * carry `Prospect_Code` / `hmWaitlistProspect_Id` only.
     *
     * If someone adds a ResProspects line with `Prospect_Code` set, treat as existing guest — no INSERT.
     */
    const prospectInsertRows = res.rows.filter(row => !row['Prospect_Code']?.trim());

    const bedroomChoices = this.extractBedroomChoices(wl.rows);
    const clientId = input.clientId?.trim() || DEFAULT_CLIENT_ID;
    const clientName = input.clientName?.trim() || DEFAULT_CLIENT_NAME;
    const pkgFileName = `ss_Aff_WaitList_Bulk_Import_${primaryProperty}_Case${caseId}.pkg`;

    const prospectMap = tempProspectTable(primaryProperty);
    const wlMap = tempWlProspectTable(primaryProperty);

    const lines: string[] = [];
    lines.push(...notesSection(pkgFileName, primaryProperty, caseId, createdBy, clientId, clientName, bedroomChoices));
    if (tenantRows.length) {
      lines.push(
        '//NOTES',
        `  Tenant rows : ${tenantRows.length} row(s) in ETL_Residential_ResTenants.CSV are NOT applied by this package.`,
        '  Action      : Import tenants via ETL Import (ResTenants) or a separate residential .pkg before/after this run.',
        '  Reason      : Bulk waitlist packages include Prospect + affordable waitlist tables only.',
        '//END NOTES',
        ''
      );
    }
    if (wl.rows.length && prospectInsertRows.length === 0) {
      lines.push(
        '//NOTES',
        '  Prospect INSERTs : None — ETL_Residential_ResProspects.CSV has no new-guest rows.',
        '  Expected ETL   : Exported ResProspects lines exist only when the source row has no Voyager prospect code;',
        '                   existing guests are omitted; waitlist CSVs reference them via Prospect_Code.',
        '  If you need new Prospect rows : ensure ResProspects has data rows with Prospect_Code blank',
        '                   and Ext_Ref_Prospect_Id set (same as tool export).',
        '//END NOTES',
        ''
      );
    }
    lines.push('//SQL');
    lines.push('SET XACT_ABORT ON');
    lines.push('BEGIN TRAN');
    lines.push('');
    lines.push(
      'DECLARE @hProperty NUMERIC(18,0),',
      '        @hProspect NUMERIC(18,0),',
      '        @ProspectLastNumber NUMERIC(18,0),',
      '        @propcode VARCHAR(8)'
    );
    lines.push(
      `SELECT @hProperty = hMy FROM Property WHERE LTRIM(RTRIM(sCode)) = ${sqlStr(primaryProperty)}`
    );

    const prefMaster = input.etlFiles['ETL_Affordable_WaitlistPreference.CSV']?.trim()
      ? parseEtlCsvContent(input.etlFiles['ETL_Affordable_WaitlistPreference.CSV'])
      : { rows: [] as Record<string, string>[] };
    const prefProp = input.etlFiles['ETL_Affordable_WaitlistPropertyPreference.CSV']?.trim()
      ? parseEtlCsvContent(input.etlFiles['ETL_Affordable_WaitlistPropertyPreference.CSV'])
      : { rows: [] as Record<string, string>[] };
    const prefProspect = input.etlFiles['ETL_Affordable_WaitlistProspectPreference.CSV']?.trim()
      ? parseEtlCsvContent(input.etlFiles['ETL_Affordable_WaitlistProspectPreference.CSV'])
      : { rows: [] as Record<string, string>[] };

    if (prefMaster.rows.length) {
      lines.push('');
      lines.push(pkgSectionComment('WLPREFERENCE'));
      for (const row of prefMaster.rows) {
        if (!shouldInsertMasterPreference(row)) continue;
        const code = row['Preference_Code']?.trim();
        if (!code) continue;
        const stmt = buildInsert('WLPREFERENCE', row, WL_MASTER_PREF_ETL_MAP, code, primaryProperty, {});
        if (stmt) {
          lines.push(
            ...wrapIfNotExists(
              `SELECT 1 FROM WLPREFERENCE WHERE LTRIM(RTRIM(SCODE)) = ${sqlStr(code)}`,
              stmt
            )
          );
        }
      }
    }

    if (prefProp.rows.length) {
      lines.push('');
      lines.push(pkgSectionComment('hmWaitlistPropertyPreference'));
      for (const row of prefProp.rows) {
        const ext = row['hmWaitlistPropertyPreference_Id'] || row['Waitlist_Preference_Code'] || '';
        const propCode = row['Property_Code']?.trim() || primaryProperty;
        for (const line of buildPropertyPreferenceInsertLines(row, ext, propCode, primaryProperty)) {
          lines.push(line);
        }
      }
    }

    lines.push('');
    lines.push(pkgSectionComment('Prospect'));
    for (const row of prospectInsertRows) {
      const stmt = buildProspectInsert(row, primaryProperty);
      if (stmt) lines.push(stmt);
    }

    const prospectExtRefs = prospectInsertRows
      .map(row => row['Ext_Ref_Prospect_Id']?.trim())
      .filter((ref): ref is string => !!ref);
    lines.push('');
    lines.push(...missingProspectCodeSql(prospectExtRefs));
    lines.push('');
    lines.push(...prospectMapSql(primaryProperty));
    lines.push(pkgSectionComment('hmWaitlistProspect'));
    for (const row of wl.rows) {
      const extRef = row['hmWaitlistProspect_Id'] || row['Prospect_Code'] || '';
      const stmt = buildInsert('hmWaitlistProspect', row, WL_PROSPECT_ETL_MAP, extRef, primaryProperty, {
        prospectMap,
        wlMap
      });
      if (stmt) lines.push(stmt);
    }

    lines.push('');
    lines.push(...wlProspectMapSql(primaryProperty));

    if (prefProspect.rows.length) {
      lines.push(pkgSectionComment('hmWaitlistProspectPreference'));
      for (const row of prefProspect.rows) {
        const wlExt = row['hmWaitlistProspect_Id'] || row['Prospect_Code'] || '';
        const stmt = buildInsert('hmWaitlistProspectPreference', row, WL_PROSPECT_PREF_ETL_MAP, wlExt, primaryProperty, {
          prospectMap,
          wlMap
        });
        if (stmt) lines.push(stmt);
      }
      lines.push('');
    }

    lines.push(pkgSectionComment('hmWaitlistProspectProperties'));
    for (const row of props.rows) {
      const wlExt = row['hmWaitlistProspect_Id'] || row['Prospect_Code'] || '';
      const propCode = row['Property_Code']?.trim() || primaryProperty;
      const stmt = buildInsert('hmWaitlistProspectProperties', row, WL_PROP_ETL_MAP, wlExt, propCode, {
        prospectMap,
        wlMap,
        hpropertyVar: propCode === primaryProperty ? '@hProperty' : undefined
      });
      if (stmt) lines.push(stmt);
    }

    lines.push('');
    lines.push(pkgSectionComment('hmWaitlistDates'));
    const sortedDates = [...dates.rows].sort((a, b) =>
      (a['Contact_Date_Time'] || '').localeCompare(b['Contact_Date_Time'] || '')
    );
    for (const row of sortedDates) {
      const wlExt = row['hmWaitlistProspect_Id'] || row['Prospect_Code'] || '';
      const stmt = buildInsert('hmWaitlistDates', row, WL_DATE_ETL_MAP, wlExt, primaryProperty, {
        prospectMap,
        wlMap
      });
      if (stmt) lines.push(stmt);
    }

    lines.push('');
    lines.push('COMMIT TRAN');
    lines.push('GO');
    lines.push('//END SQL');

    return {
      pkgFileName,
      pkgContent: joinPackageLines(lines),
      propertyCode: primaryProperty,
      prospectCount: prospectInsertRows.length,
      wlCount: wl.rows.length,
      dateCount: dates.rows.length,
      propCount: props.rows.length,
      bedroomChoices,
      preferenceEtlsSkipped: []
    };
  }

  private resolvePrimaryProperty(
    resRows: Record<string, string>[],
    wlRows: Record<string, string>[],
    _propRows: Record<string, string>[]
  ): string {
    /** Home property for @hProperty — from prospects/WL only (prop rows may list sister sites). */
    const codes = new Set<string>();
    for (const row of [...resRows, ...wlRows]) {
      const c = row['Property_Code']?.trim();
      if (c) codes.add(c);
    }
    if (codes.size > 1) {
      throw new Error(
        `Multiple home property codes in ResProspects / WaitlistProspect ETL: ${[...codes].sort().join(', ')}. ` +
          'Use one property folder per package.'
      );
    }
    if (codes.size === 0) {
      throw new Error('Could not determine property code from ResProspects or WaitlistProspect ETL.');
    }
    return [...codes][0];
  }

  private assertBedroomChoices(wlRows: Record<string, string>[]): void {
    const errors: string[] = [];
    for (const row of wlRows) {
      const wlId =
        row['hmWaitlistProspect_Id'] || row['Prospect_Code'] || row['Property_Code'] || 'unknown';
      const selected: [string, number][] = [];

      for (const col of BEDROOM_CHOICE_COLUMNS) {
        const raw = row[col]?.trim() ?? '';
        if (!raw) {
          if (col === 'Bedroom_Choice_1') {
            errors.push(`${wlId}: Bedroom_Choice_1 is required (0-9 BR).`);
          }
          continue;
        }
        const br = parseInt(raw, 10);
        if (Number.isNaN(br)) {
          errors.push(`${wlId}: ${col} '${raw}' is not a valid bedroom number.`);
          continue;
        }
        if (br === BEDROOM_NOT_SELECTED) {
          if (col === 'Bedroom_Choice_1') {
            errors.push(`${wlId}: Bedroom_Choice_1 cannot be -1; first choice must be 0-9 BR.`);
          }
          continue;
        }
        if (br < BEDROOM_MIN || br > BEDROOM_MAX) {
          errors.push(`${wlId}: ${col} value ${br} is invalid; Voyager waitlist setup only allows 0-9 BR.`);
          continue;
        }
        selected.push([col, br]);
      }

      const seen = new Set<number>();
      for (const [, br] of selected) {
        if (seen.has(br)) {
          errors.push(`${wlId}: duplicate bedroom choice ${br} in ${BEDROOM_CHOICE_COLUMNS.join(', ')}.`);
          break;
        }
        seen.add(br);
      }
    }

    if (errors.length) {
      const preview = errors.slice(0, 15).join('\n  ');
      const extra = errors.length > 15 ? `\n  ... and ${errors.length - 15} more` : '';
      throw new Error(
        'Invalid bedroom choice value(s) in ETL_Affordable_WaitlistProspect.CSV. ' +
          'Voyager only allows 0-9 BR (-1 = not selected for 2nd/3rd choice only).\n  ' +
          preview +
          extra
      );
    }
  }

  private extractBedroomChoices(wlRows: Record<string, string>[]): number[] {
    const choices = new Set<number>();
    for (const row of wlRows) {
      for (const col of BEDROOM_CHOICE_COLUMNS) {
        const raw = row[col]?.trim();
        if (!raw) continue;
        const br = parseInt(raw, 10);
        if (!Number.isNaN(br) && br >= BEDROOM_MIN && br <= BEDROOM_MAX) {
          choices.add(br);
        }
      }
    }
    return [...choices].sort((a, b) => a - b);
  }
}

function sqlStr(val: string): string {
  if (!val) return 'NULL';
  return `'${val.replace(/'/g, "''")}'`;
}

function prospectExtraColumns(row: Record<string, string>): Record<string, string> {
  const status = row['Status']?.trim() ?? '';
  let sStatus = 'Prospect';
  if (status === '7') sStatus = 'Resident';
  else if (status === '4') sStatus = 'Canceled Guest';

  const extras: Record<string, string> = {
    sStatus: sqlStr(sStatus),
    bSubsidized: '0',
    bOccupant: '0',
    iLeaseStep: '0'
  };
  if (!status) extras['iType'] = '6';
  return extras;
}

function tempProspectTable(propertyCode: string): string {
  return `#Temp_Backup_Prospect_${propertyCode}`;
}

function tempWlProspectTable(propertyCode: string): string {
  return `#Temp_Backup_WlProspect_${propertyCode}`;
}

function sqlLit(
  val: string,
  kind: SqlValueKind,
  row: Record<string, string>,
  extRef: string,
  propCode: string,
  ctx: { hpropertyVar?: string; prospectMap?: string; wlMap?: string }
): string | null {
  if (kind === 'skip' || kind.endsWith('_validate')) return null;

  if (kind === 'property_lookup') {
    if (ctx.hpropertyVar) return ctx.hpropertyVar;
    const code = val || propCode;
    if (!code) return null;
    return `(SELECT hMy FROM Property WHERE LTRIM(RTRIM(sCode)) = ${sqlStr(code)})`;
  }

  if (kind === 'tenant_lookup') {
    if (!val) return null;
    return `(SELECT TOP 1 hMyPerson FROM Tenant t WHERE t.sExtReference = ${sqlStr(val)})`;
  }

  if (kind === 'prospect_lookup') {
    const key = val || extRef;
    if (!key) return null;
    const keyLower = `LTRIM(RTRIM(LOWER(${sqlStr(key)})))`;
    if (ctx.prospectMap) {
      return `(SELECT TOP 1 hMy FROM ${ctx.prospectMap} WHERE LTRIM(RTRIM(LOWER(sExtReference))) = ${keyLower} OR LTRIM(RTRIM(LOWER(sCode))) = ${keyLower})`;
    }
    return `(SELECT TOP 1 hMy FROM Prospect WHERE hProperty = @hProperty AND (LTRIM(RTRIM(LOWER(sExtReference))) = ${keyLower} OR LTRIM(RTRIM(LOWER(sCode))) = ${keyLower}))`;
  }

  if (kind === 'wl_prospect_lookup') {
    const key = val || extRef;
    if (!key) return null;
    if (ctx.wlMap) {
      return `(SELECT hMy FROM ${ctx.wlMap} WHERE sExtReference = ${sqlStr(key)})`;
    }
    return `(SELECT TOP 1 hMy FROM hmWaitlistProspect WHERE sExtReference = ${sqlStr(key)})`;
  }

  if (kind === 'wl_preference_lookup') {
    const code =
      val?.trim() ||
      row['Preference_Code']?.trim() ||
      row['Waitlist_Preference_Code']?.trim() ||
      row['WLPreference_Id']?.trim() ||
      '';
    if (!code) return null;
    return `(SELECT TOP 1 HMY FROM WLPREFERENCE WHERE LTRIM(RTRIM(SCODE)) = ${sqlStr(code)})`;
  }

  if (kind === 'wl_preference_ext_lookup') {
    const prefKey =
      val?.trim() ||
      row['wlPreference_Id']?.trim() ||
      row['WLPreference_Id']?.trim() ||
      row['Preference_Code']?.trim() ||
      row['Waitlist_Preference_Code']?.trim() ||
      '';
    if (!prefKey) return null;
    const keyLower = `LTRIM(RTRIM(LOWER(${sqlStr(prefKey)})))`;
    return `(SELECT TOP 1 HMY FROM WLPREFERENCE WHERE LTRIM(RTRIM(LOWER(sExtReference))) = ${keyLower} OR LTRIM(RTRIM(SCODE)) = ${sqlStr(prefKey)})`;
  }

  if (kind === 'status_from_contact') {
    const ct = row['Contact_Type'] || '1';
    if (ct === '1') return '0';
    return val || '0';
  }

  if (kind === 'int_default_1') return val || '1';

  if (kind === 'bedroom_choice') {
    if (!val || val === String(BEDROOM_NOT_SELECTED)) return String(BEDROOM_NOT_SELECTED);
    const br = parseInt(val, 10);
    if (Number.isNaN(br) || br < BEDROOM_MIN || br > BEDROOM_MAX) return null;
    return String(br);
  }

  if (kind === 'int' || kind === 'bool_int' || kind === 'decimal') {
    return val === '' ? null : val;
  }

  if (kind === 'datetime') {
    if (!val) return null;
    return `CONVERT(DATETIME, ${sqlStr(val)}, 101)`;
  }

  if (kind === 'string') {
    if (!val) return null;
    return sqlStr(val);
  }

  return val ? sqlStr(val) : null;
}

function buildInsert(
  table: string,
  row: Record<string, string>,
  mapping: Record<string, [string, SqlValueKind]>,
  extRef: string,
  propCode: string,
  ctx: {
    hpropertyVar?: string;
    prospectMap?: string;
    wlMap?: string;
    extraCols?: Record<string, string>;
  }
): string | null {
  const cols: string[] = [];
  const vals: string[] = [];
  const extraCols = ctx.extraCols ?? {};

  for (const [etlCol, [dbCol, kind]] of Object.entries(mapping)) {
    if (dbCol.startsWith('_')) continue;
    if (etlCol in extraCols) continue;
    const lit = sqlLit(row[etlCol] ?? '', kind, row, extRef, propCode, ctx);
    if (lit === null) continue;
    cols.push(dbCol);
    vals.push(lit);
  }

  for (const [dbCol, lit] of Object.entries(extraCols)) {
    if (cols.includes(dbCol)) continue;
    cols.push(dbCol);
    vals.push(lit);
  }

  if (!cols.length) return null;
  return `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${vals.join(', ')})`;
}

function buildPropertyPreferenceInsertLines(
  row: Record<string, string>,
  extRef: string,
  propCode: string,
  primaryProperty: string
): string[] {
  const onHomeProperty = propCode === primaryProperty;
  const insert = buildInsert('hmWaitlistPropertyPreference', row, WL_PROPERTY_PREF_ETL_MAP, extRef, propCode, {
    hpropertyVar: onHomeProperty ? '@hProperty' : undefined
  });
  if (!insert) return [];

  const prefCode =
    row['wlPreference_Id']?.trim() ||
    row['Waitlist_Preference_Code']?.trim() ||
    row['Preference_Code']?.trim();
  if (!prefCode) return [insert];

  const hProp = onHomeProperty
    ? '@hProperty'
    : sqlLit(row['Property_Code'] ?? '', 'property_lookup', row, extRef, propCode, {});
  const hPref = sqlPreferenceByCode(prefCode);
  if (!hProp || !hPref) return [insert];

  return wrapIfNotExists(
    `SELECT 1 FROM hmWaitlistPropertyPreference WHERE hProperty = ${hProp} AND hPreference = ${hPref}`,
    insert
  );
}

function sqlPreferenceByCode(code: string): string {
  return `(SELECT TOP 1 HMY FROM WLPREFERENCE WHERE LTRIM(RTRIM(SCODE)) = ${sqlStr(code)})`;
}

function buildProspectInsert(row: Record<string, string>, primaryProperty: string): string | null {
  const extRef = row['Ext_Ref_Prospect_Id'] ?? '';
  const extra = prospectExtraColumns(row);
  return buildInsert('Prospect', row, PROSPECT_ETL_MAP, extRef, primaryProperty, {
    hpropertyVar: '@hProperty',
    extraCols: extra
  });
}

/** Assign Prospect.sCode via PersonCode iType 23 when new prospects need Voyager codes. */
function missingProspectCodeSql(extReferences: string[]): string[] {
  if (!extReferences.length) return [];

  const inList = extReferences.map(ref => sqlStr(ref.trim().toLowerCase())).join(', ');
  return [
    '/* Generate missing prospect codes (Prospect.sCode was not set on INSERT) */',
    "IF OBJECT_ID('tempdb..#TmpMissingProspectCode') IS NOT NULL",
    '    DROP TABLE #TmpMissingProspectCode',
    '',
    'SELECT p.hMy',
    'INTO   #TmpMissingProspectCode',
    'FROM   Prospect p',
    'WHERE  p.hProperty = @hProperty',
    'AND    p.sCode     IS NULL',
    `AND    LTRIM(RTRIM(LOWER(p.sExtReference))) IN (${inList})`,
    '',
    '/* PersonCode iType = 23 is the shared prospect code counter */',
    'IF NOT EXISTS (SELECT 1 FROM PersonCode WHERE iType = 23)',
    '    INSERT INTO PersonCode (iType, lLastNumber) VALUES (23, 0)',
    '',
    'DECLARE Missing_Prospect CURSOR LOCAL FAST_FORWARD READ_ONLY',
    'FOR',
    '    SELECT hMy',
    '    FROM   #TmpMissingProspectCode',
    '    ORDER BY hMy',
    '',
    'OPEN Missing_Prospect',
    '',
    'FETCH NEXT FROM Missing_Prospect INTO @hProspect',
    '',
    'WHILE @@FETCH_STATUS = 0',
    'BEGIN',
    '',
    '    SELECT @ProspectLastNumber = lLastNumber + 1 FROM PersonCode WHERE iType = 23',
    '',
    '    UPDATE PersonCode',
    '    SET    lLastNumber = @ProspectLastNumber',
    '    WHERE  iType = 23',
    '',
    '    SELECT @propcode = STUFF(',
    "        'p0000000',",
    '        (9 - LEN(LTRIM(STR(@ProspectLastNumber)))),',
    '        LEN(LTRIM(STR(@ProspectLastNumber))),',
    '        LTRIM(STR(@ProspectLastNumber))',
    '    )',
    '',
    '    UPDATE Prospect',
    '    SET    sCode = @propcode',
    '    WHERE  hMy   = @hProspect',
    '    AND    sCode IS NULL',
    '',
    '    FETCH NEXT FROM Missing_Prospect INTO @hProspect',
    '',
    'END',
    '',
    'CLOSE Missing_Prospect',
    'DEALLOCATE Missing_Prospect',
    '',
    'DROP TABLE #TmpMissingProspectCode'
  ];
}

function prospectMapSql(propertyCode: string): string[] {
  const table = tempProspectTable(propertyCode);
  return [
    'SELECT sExtReference, sCode, hMy',
    `INTO   ${table}`,
    'FROM   Prospect',
    'WHERE  hProperty = @hProperty',
    ''
  ];
}

function wlProspectMapSql(propertyCode: string): string[] {
  const table = tempWlProspectTable(propertyCode);
  return [
    'SELECT wlp.sExtReference, wlp.hMy',
    `INTO   ${table}`,
    'FROM   hmWaitlistProspect wlp',
    'INNER  JOIN Prospect p ON p.hMy = wlp.hProspect',
    'WHERE  p.hProperty = @hProperty',
    ''
  ];
}

/** Skip master preference row when ETL marks it as link-only (Update_Preference = 0). */
function shouldInsertMasterPreference(row: Record<string, string>): boolean {
  const raw = row['Update_Preference']?.trim();
  if (raw === '' || raw === undefined) return true;
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return true;
  return n !== 0;
}

function notesSection(
  pkgName: string,
  propertyCode: string,
  caseId: string,
  createdBy: string,
  clientId: string,
  clientName: string,
  bedroomChoices: number[]
): string[] {
  const brLabel = bedroomChoices.length ? bedroomChoices.join(', ') : 'none';
  const date = new Date().toLocaleDateString('en-US');
  return [
    '//NOTES',
    `  Name        : ${pkgName}`,
    `  Case ID     : ${caseId}`,
    `  Client ID   : ${clientId}`,
    `  Client Name : ${clientName}`,
    `  Created By  : ${createdBy}`,
    `  Date        : ${date}`,
    `  Description : This package will bulk import the waiting list applicant in property ${propertyCode}. [${brLabel}]`,
    '  Notes       : Package is case specific. Do not use this package for any other case.',
    '//END NOTES',
    ''
  ];
}
