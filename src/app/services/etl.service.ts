import { Injectable } from '@angular/core';
import { GeneratedCsvFile, ImportRow, ImportSettings, PreferenceRow } from '../models/waitlist.models';
import { buildEtlCsv, commentToSingleLine, trimString } from '../utils/string-utils';
import {
  add12Months,
  adjustCommentDateTime,
  formatDateTime,
  formatDateTimeAmPm,
  formatVoyagerDateTime,
  generateUniqueId,
  parseDate,
  rowUniqueId
} from '../utils/date-utils';
import { MidnightTimePolicyService } from './midnight-time-policy.service';

@Injectable({ providedIn: 'root' })
export class EtlService {
  constructor(private readonly midnightPolicy: MidnightTimePolicyService) {}

  private voyagerTime(value: unknown): string {
    return formatVoyagerDateTime(value, this.midnightPolicy.current());
  }

  private voyagerCommentTime(value: unknown): string {
    return adjustCommentDateTime(value, this.midnightPolicy.current());
  }

  generateCsvFiles(
    importRows: ImportRow[],
    preferences: PreferenceRow[],
    settings: ImportSettings
  ): GeneratedCsvFile[] {
    const uniqueId = generateUniqueId();
    const totalRows = importRows.length;

    const files = [
      this.createProspectCsv(importRows, settings, uniqueId, totalRows),
      this.createTenantCsv(importRows, uniqueId, totalRows),
      this.createWaitlistProspectCsv(importRows, uniqueId, totalRows),
      this.createWaitlistProspectPropertiesCsv(importRows, uniqueId, totalRows),
      this.createWaitlistDatesCsv(importRows, uniqueId, totalRows)
    ];
    if (preferences.length > 0) {
      files.push(
        this.createWaitlistProspectPreferencesCsv(importRows, uniqueId, totalRows),
        this.createWaitlistPropertyPreferencesCsv(preferences),
        this.createWaitlistPreferencesCsv(preferences)
      );
    }
    return files;
  }

  private createProspectCsv(
    rows: ImportRow[],
    settings: ImportSettings,
    uniqueId: string,
    totalRows: number
  ): GeneratedCsvFile {
    const headers = this.resProspectHeaders();
    const dataRows: unknown[][] = [];

    for (let i = 0; i < totalRows; i++) {
      const row = rows[i];
      // New guests only: omit ResProspects line when Voyager prospect code already exists; package skips INSERT then.
      if (trimString(row.prospectCode)) continue;

      const status = trimString(row.dtMoveIn) ? '7' : trimString(row.dtRemoved) ? '4' : '6';
      dataRows.push([
        trimString(row.prospectCode),
        trimString(row.property),
        status,
        trimString(row.firstName),
        trimString(row.lastName),
        this.voyagerTime(row.dtApplication),
        settings.source,
        settings.agent,
        trimString(row.dtMoveIn) ? rowUniqueId(uniqueId, i + 1) : '',
        '', '', '',
        trimString(row.address1),
        trimString(row.address2),
        trimString(row.city),
        trimString(row.state),
        trimString(row.zip),
        '',
        trimString(row.homePhone),
        '',
        trimString(row.cellPhone),
        '', '',
        trimString(row.email),
        ...Array(62).fill(''),
        settings.firstContactType,
        ...Array(35).fill(''),
        rowUniqueId(uniqueId, i + 1)
      ]);
    }

    return {
      filename: 'ETL_Residential_ResProspects.CSV',
      content: buildEtlCsv('ResProspects', headers, dataRows)
    };
  }

  private createTenantCsv(rows: ImportRow[], uniqueId: string, totalRows: number): GeneratedCsvFile {
    const headers = this.resTenantHeaders();
    const dataRows: unknown[][] = [];

    for (let i = 0; i < totalRows; i++) {
      const row = rows[i];
      if (!trimString(row.dtMoveIn)) continue;

      dataRows.push([
        trimString(row.property),
        '',
        trimString(row.unitCode),
        0,
        trimString(row.firstName),
        trimString(row.lastName),
        rowUniqueId(uniqueId, i + 1),
        '', rowUniqueId(uniqueId, i + 1), '',
        '',
        '',
        '', '', '', '',
        trimString(row.address1),
        trimString(row.address2),
        trimString(row.city),
        trimString(row.state),
        trimString(row.zip),
        trimString(row.email),
        trimString(row.homePhone),
        trimString(row.cellPhone),
        ...Array(6).fill(''),
        this.voyagerTime(row.dtMoveIn),
        this.voyagerTime(row.dtMoveIn),
        '',
        this.voyagerTime(row.dtMoveIn),
        add12Months(row.dtMoveIn),
        ...Array(58).fill('')
      ]);
    }

    return {
      filename: 'ETL_Residential_ResTenants.CSV',
      content: buildEtlCsv('ResTenants', headers, dataRows)
    };
  }

  private createWaitlistProspectCsv(rows: ImportRow[], uniqueId: string, totalRows: number): GeneratedCsvFile {
    const headers = [
      'Property_Code', 'Tenant_Code', 'Prospect_Code', 'Household_Size', 'Bedroom_Choice_1',
      'Bedroom_Choice_2', 'Bedroom_Choice_3', 'Comment', 'Is_HUD_Mobility_Impaired',
      'Is_HUD_Hearing_Impaired', 'Is_HUD_Visually_Impaired', 'HUD_Income_Limit',
      'HUD_RAP236_Eligibility', 'Is_HUD_Displaced', 'TC_Special_Needs', 'TC_Percent_AMGI',
      'Is_RD_Displaced_Priority', 'Is_RD_Requires_Handicap_Unit', 'Is_RD_RA_Eligible',
      'Is_RD_Congregate_Eligible', 'RD_Priority_Type', 'RD_Income_Limit', 'Ethnicity', 'Gender',
      'Is_Race_White', 'Is_Race_Black', 'Is_Race_Asian', 'Is_Race_Pacific_Islander',
      'Is_Race_Native_American', 'Is_Race_Other', 'Is_Race_Declined', 'RD_Race_Determination_Code',
      'hmWaitlistProspect_Id', 'Total_Annual_Income'
    ];

    const dataRows = rows.slice(0, totalRows).map((row, i) => {
      const hmId = rowUniqueId(uniqueId, i + 1);
      const prospCode = trimString(row.prospectCode) || hmId;
      return [
        trimString(row.property),
        trimString(row.dtMoveIn) ? hmId : '',
        prospCode,
        trimString(row.householdSize),
        trimString(row.bedroomSize1),
        this.blankToNeg1(row.bedroomSize2),
        this.blankToNeg1(row.bedroomSize3),
        trimString(row.generalComment),
        this.yesToNeg1(row.mobilityImpaired),
        this.yesToNeg1(row.hearingImpaired),
        this.yesToNeg1(row.visuallyImpaired),
        this.incomeLimitCode(row.incomeLimit),
        this.eligibility236Code(row.eligibility236),
        '', '', trimString(row.amgi),
        '', this.handicapAny(row), '', '', '', '',
        this.ethnicityCode(row.ethnicity),
        this.genderCode(row.gender),
        this.yesToNeg1(row.white),
        this.yesToNeg1(row.black),
        this.yesToNeg1(row.asian),
        this.yesToNeg1(row.pacificIslander),
        this.yesToNeg1(row.nativeAmerican),
        this.yesToNeg1(row.other),
        this.yesToNeg1(row.declinedToReport),
        '',
        hmId,
        trimString(row.annualIncome)
      ];
    });

    dataRows.forEach(r => {
      if (!trimString(r[2] as string)) r[2] = r[32];
    });

    return {
      filename: 'ETL_Affordable_WaitlistProspect.CSV',
      content: buildEtlCsv('AffWaitlistProspects', headers, dataRows)
    };
  }

  private createWaitlistProspectPropertiesCsv(
    rows: ImportRow[],
    uniqueId: string,
    totalRows: number
  ): GeneratedCsvFile {
    const headers = ['Property_Code', 'Prospect_Code', 'hmWaitlistProspectProperties_Id', 'hmWaitlistProspect_Id'];
    const dataRows: unknown[][] = [];

    for (let i = 0; i < totalRows; i++) {
      const row = rows[i];
      const baseId = rowUniqueId(uniqueId, i + 1);
      const prospCode = trimString(row.prospectCode) || baseId;
      let propNum = 1;

      dataRows.push([
        trimString(row.property),
        prospCode,
        `${baseId}-${propNum}`,
        baseId
      ]);

      row.properties.forEach(prop => {
        if (trimString(prop)) {
          propNum++;
          dataRows.push([
            trimString(prop),
            prospCode,
            `${baseId}-${propNum}`,
            baseId
          ]);
        }
      });
    }

    dataRows.forEach(r => {
      if (!trimString(r[1] as string)) r[1] = r[3];
    });

    return {
      filename: 'ETL_Affordable_WaitlistProspectProperty.CSV',
      content: buildEtlCsv('AffWaitlistProspectProperties', headers, dataRows)
    };
  }

  private createWaitlistDatesCsv(rows: ImportRow[], uniqueId: string, totalRows: number): GeneratedCsvFile {
    const headers = [
      'Prospect_Code', 'Contact_Type', 'Contact_Date_Time', 'Contact_Date', 'Status',
      'Comment', 'Created_Date', 'Last_Modified_Date', 'hmWaitlistDates_Id', 'hmWaitlistProspect_Id'
    ];
    const dataRows: unknown[][] = [];

    for (let i = 0; i < totalRows; i++) {
      const row = rows[i];
      const baseId = rowUniqueId(uniqueId, i + 1);
      const prospCode = trimString(row.prospectCode) || baseId;
      let idSuffix = 2;

      dataRows.push([
        prospCode, 1,
        this.voyagerTime(row.dtApplication),
        this.voyagerTime(row.dtApplication),
        0,
        this.truncateComment(row.eventComment, 200),
        '', '',
        `${baseId}-1`,
        baseId
      ]);

      row.commentDateTimes.forEach((dt, ci) => {
        if (!trimString(dt)) return;
        const cmt = this.truncateComment(row.comments[ci], 200);
        dataRows.push([
          prospCode, 5,
          this.voyagerCommentTime(dt),
          this.voyagerCommentTime(dt),
          0, cmt, '', '',
          `${baseId}-${idSuffix}`,
          baseId
        ]);
        idSuffix++;
      });

      if (trimString(row.dtMoveIn)) {
        dataRows.push([
          prospCode, 6,
          this.voyagerTime(row.dtMoveIn),
          this.voyagerTime(row.dtMoveIn),
          2,
          this.truncateComment(row.eventComment, 200),
          '', '',
          `${baseId}-6`,
          baseId
        ]);
      }

      if (trimString(row.dtRemoved)) {
        dataRows.push([
          prospCode, 4,
          this.voyagerTime(row.dtRemoved),
          this.voyagerTime(row.dtRemoved),
          1,
          this.truncateComment(row.eventComment, 200),
          '', '',
          `${baseId}-4`,
          baseId
        ]);
      }
    }

    dataRows.sort((a, b) => {
      const pa = String(a[0]).localeCompare(String(b[0]));
      if (pa !== 0) return pa;
      const da = parseDate(a[2])?.getTime() ?? 0;
      const db = parseDate(b[2])?.getTime() ?? 0;
      return da - db;
    });

    dataRows.forEach(r => {
      if (!trimString(r[0] as string)) r[0] = r[9];
    });

    return {
      filename: 'ETL_Affordable_WaitlistDate.CSV',
      content: buildEtlCsv('AffWaitlistDates', headers, dataRows)
    };
  }

  private createWaitlistProspectPreferencesCsv(
    rows: ImportRow[],
    uniqueId: string,
    totalRows: number
  ): GeneratedCsvFile {
    const headers = [
      'WLPreference_Id', 'hmWaitlistProspect_Id', 'Prospect_Code', 'Property_Code',
      'Preference_Code', 'hmWaitlistProspectPreference_Id'
    ];
    const dataRows: unknown[][] = [];

    for (let i = 0; i < totalRows; i++) {
      const row = rows[i];
      const wlPrefId = rowUniqueId(uniqueId, i + 1);
      const prospCode = trimString(row.prospectCode) || wlPrefId;
      let prefNum = 0;

      row.preferences.forEach(pref => {
        if (trimString(pref)) {
          prefNum++;
          dataRows.push([
            trimString(pref),
            wlPrefId,
            prospCode,
            trimString(row.property),
            trimString(pref),
            prefNum === 1 ? `${wlPrefId}-wlpp` : `${wlPrefId}-wlpp-${prefNum - 1}`
          ]);
        }
      });
    }

    dataRows.forEach(r => {
      if (!trimString(r[2] as string)) r[2] = r[1];
    });

    return {
      filename: 'ETL_Affordable_WaitlistProspectPreference.CSV',
      content: buildEtlCsv('AffWaitlistProspectPreferences', headers, dataRows)
    };
  }

  private createWaitlistPropertyPreferencesCsv(preferences: PreferenceRow[]): GeneratedCsvFile {
    const headers = [
      'Property_Code', 'Waitlist_Preference_Code', 'Weight',
      'hmWaitlistPropertyPreference_Id', 'wlPreference_Id'
    ];
    const dataRows = preferences
      .filter(p => trimString(p.property) || trimString(p.preferenceCode))
      .map(p => [
        trimString(p.property),
        trimString(p.preferenceCode),
        trimString(p.weight),
        `${trimString(p.property)}${trimString(p.preferenceCode)}${trimString(p.weight)}`,
        trimString(p.preferenceCode)
      ]);

    return {
      filename: 'ETL_Affordable_WaitlistPropertyPreference.CSV',
      content: buildEtlCsv('AffWaitlistPropertyPreferences', headers, dataRows)
    };
  }

  private createWaitlistPreferencesCsv(preferences: PreferenceRow[]): GeneratedCsvFile {
    const headers = [
      'WLPreference_Id', 'Preference_Code', 'Description', 'Preference_Type', 'Long_Desc', 'Update_Preference'
    ];
    const dataRows = preferences
      .filter(p => trimString(p.preferenceCode))
      .map(p => [
        trimString(p.preferenceCode),
        trimString(p.preferenceCode),
        trimString(p.description),
        trimString(p.preferenceType),
        trimString(p.longDescription),
        -1
      ]);

    return {
      filename: 'ETL_Affordable_WaitlistPreference.CSV',
      content: buildEtlCsv('AffWaitlistPreferences', headers, dataRows)
    };
  }

  private yesToNeg1(value: string): number {
    return trimString(value).toUpperCase() === 'YES' ? -1 : 0;
  }

  private blankToNeg1(value: string): number | string {
    return trimString(value) === '' ? -1 : trimString(value);
  }

  private incomeLimitCode(value: string): number | string {
    const map: Record<string, number> = { ELI: 1, VLI: 2, LI: 3, BIMR: 4, OI: 5 };
    return map[trimString(value).toUpperCase()] ?? '';
  }

  private eligibility236Code(value: string): number | string {
    const v = trimString(value);
    if (v === 'RAP Eligible') return 1;
    if (v === 'Below Market') return 2;
    if (v === 'Market') return 3;
    return '';
  }

  private ethnicityCode(value: string): number | string {
    const v = trimString(value);
    if (v === '1-Hispanic') return 1;
    if (v === '2-Non-Hispanic') return 2;
    if (v === '0-Declined to Report') return 0;
    return '';
  }

  private genderCode(value: string): string {
    const v = trimString(value);
    if (v === 'Male') return 'M';
    if (v === 'Female') return 'F';
    if (v === 'Declined to Report') return 'D';
    return '';
  }

  private handicapAny(row: ImportRow): number {
    const fields = [row.mobilityImpaired, row.hearingImpaired, row.visuallyImpaired];
    return fields.some(f => trimString(f).toUpperCase() === 'YES') ? -1 : 0;
  }

  private truncateComment(value: string, maxLen: number): string {
    const s = commentToSingleLine(value);
    return s.length > maxLen ? s.substring(0, maxLen) : s;
  }

  private resProspectHeaders(): string[] {
    return [
      'Prospect_Code', 'Property_Code', 'Status', 'FirstName', 'LastName', 'First_Contacted_On',
      'Source', 'Agent', 'Tenant_Code', 'MiddleName', 'Parent_Code', 'Salutation',
      'Address1', 'Address2', 'City', 'State', 'ZipCode', 'HowLong', 'HomePhone', 'OfficePhone',
      'CellPhone', 'Fax', 'FedId', 'Email', 'Date_Of_Birth', 'Drivers_License', 'DLState',
      'Income', 'RelationShip', 'Occupant', 'LeaseStep', 'Preferred_Rent', 'Preferred_Bedrooms',
      'Preferred_Bath', 'Preferred_MoveIn', 'UnitType_Code', 'Unit_Code', 'LeaseFrom', 'LeaseTo',
      'SecondarySource', 'Previous_Address1', 'Previous_Address2', 'Previous_City', 'Previous_State',
      'Previous_ZipCode', 'Previous_HowLong', 'Previous2_Address1', 'Previous2_Address2',
      'Previous2_City', 'Previous2_State', 'Previous2_ZipCode', 'Company', 'Position', 'DtStart',
      'Emp_Address1', 'Emp_Address2', 'Emp_City', 'Emp_State', 'Emp_Zip', 'Emp_Phone',
      'EmergencyCont_Name', 'EmergencyCont_Relation', 'EmergencyCont_TelHome', 'Emergency_Phone',
      'AutoType1', 'AutoColor1', 'License1', 'State1', 'AutoType2', 'AutoColor2', 'License2',
      'State2', 'Date_Show', 'Date_Applied', 'Date_Approved', 'Date_Canceled', 'Date_Denied',
      'Payment', 'Check_Number', 'Notes', 'Summary', 'Subsidized', 'CardType', 'CardNumber',
      'CardExpiration', 'LeaseTerm', 'FirstContactType', 'Applicant', 'QuotedRent', 'Customer',
      'TelAlt', 'WebLinks', 'B50059', 'TaxCredit', 'Home', 'RD', 'FailValidation', 'Aff_Lease_Step',
      'ShowAgent', 'Country', 'Address3', 'Address4', 'WebLinksStep', 'ProspectCopiedTo',
      'ProspectCopiedFrom', 'Roommate_Code', 'Roommate_LastName', 'Roommate_FirstName', 'Room',
      'Bed', 'Student', 'SLeadxRef', 'Maiden_Name', 'CurrentAddress_StartDate',
      'CurrentAddress_MonthlyRent', 'CurrentAddress_ReasonForMoving', 'PreviousAddress_StartDate',
      'PreviousAddress_MonthlyRent', 'PreviousAddress_ReasonForMoving',
      'CurrentEmployment_AdditionalIncome', 'CurrentEmployment_AdditionalIncomeSource',
      'InterFaceConfig', 'Ext_Ref_Prospect_Id', 'Ref_Property_ID', 'Ref_Unit_Id', 'Ext_Ref_Tenant_Id'
    ];
  }

  private resTenantHeaders(): string[] {
    return [
      'Property_Code', 'Tenant_Code', 'Unit_Code', 'Status', 'First_Name', 'Last_Name',
      'Ext_Ref_Tenant_Id', 'Ref_Property_ID', 'Ref_Prospect_Id', 'Ref_Unit_Id', 'Prospect_Code',
      'Id', 'Middle_Name', 'Social_Security_Number', 'Salutation', 'Address1', 'Address2',
      'City', 'State', 'Zipcode', 'Email', 'Phone_Number_1', 'Phone_Number_2', 'Phone_Number_3',
      'Phone_Number_4', 'Payment_Type', 'Payable_Type', 'Rent', 'Due_Day', 'Move_In_Date',
      'Lease_Sign_Date', 'Notice_Date', 'Lease_From_Date', 'Lease_To_Date', 'Move_Out_Date',
      'LeaseType', 'Renew_Date', 'General_Info_1', 'General_Info_2', 'General_Info_3',
      'General_Info_4', 'General_Info_5', 'General_Info_6', 'General_Info_7', 'General_Info_8',
      'General_Info_9', 'General_Info_10', 'General_Info_11', 'General_Info_12', 'General_Info_13',
      'General_Info_14', 'Late_Month_Rent_Deposit', 'Paid_To_Date', 'Non_Sufficient_Fund_Count',
      'LeaseGrossSQFT', 'MovedOut', 'MaintenanceNotes', 'BillToCustomer', 'ExtraAddressLine',
      'Gets1099', 'ACHOptOut', 'MTM', 'LeaseTerm', 'NoticeType', 'Affordable_Type',
      'Security_Deposit_0', 'Security_Deposit_1', 'Security_Deposit_2', 'Security_Deposit_3',
      'Security_Deposit_4', 'Security_Deposit_5', 'Security_Deposit_6', 'Security_Deposit_7',
      'Security_Deposit_8', 'Security_Deposit_9', 'LateMin', 'LatePercent', 'LateGrace',
      'LatePercent2', 'LateAmount2', 'LateGrace2', 'LateAmountMax', 'LatePercentMax', 'LatePerDay',
      'LateMinDueAmount', 'Last_Month_Rent_Deposit', 'Late_Fee_Count', 'LateDaysMax', 'LateTypeMax',
      'LateType', 'LateType2', 'Reason_For_Moveout', 'Date_Of_Birth'
    ];
  }
}
