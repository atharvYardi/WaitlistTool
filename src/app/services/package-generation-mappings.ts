/** ETL column → [Voyager column, value kind]. Ported from Generate_Waitlist_Package.py */

export type SqlValueKind =
  | 'skip'
  | 'string'
  | 'int'
  | 'bool_int'
  | 'decimal'
  | 'datetime'
  | 'int_default_1'
  | 'bedroom_choice'
  | 'property_lookup'
  | 'tenant_lookup'
  | 'prospect_lookup'
  | 'wl_prospect_lookup'
  | 'wl_preference_lookup'
  | 'wl_preference_ext_lookup'
  | 'status_from_contact';

export const PROSPECT_ETL_MAP: Record<string, [string, SqlValueKind]> = {
  /** When set, package generator skips INSERT for that row (guest already in Voyager). */
  Prospect_Code: ['_existing_prospect', 'skip'],
  Property_Code: ['hProperty', 'property_lookup'],
  Status: ['iType', 'int'],
  FirstName: ['sFirstName', 'string'],
  LastName: ['sLastName', 'string'],
  First_Contacted_On: ['dtFirstContact', 'datetime'],
  Source: ['sSource', 'string'],
  Agent: ['sAgent', 'string'],
  Address1: ['sAddr1', 'string'],
  Address2: ['sAddr2', 'string'],
  City: ['sCity', 'string'],
  State: ['sState', 'string'],
  ZipCode: ['sZip', 'string'],
  HomePhone: ['sTelHome', 'string'],
  CellPhone: ['sTelCell', 'string'],
  Email: ['sEMail', 'string'],
  FirstContactType: ['sFirstContactType', 'string'],
  Ext_Ref_Prospect_Id: ['sExtReference', 'string']
};

export const WL_PROSPECT_ETL_MAP: Record<string, [string, SqlValueKind]> = {
  Property_Code: ['_property_validate', 'skip'],
  Tenant_Code: ['hTenant', 'tenant_lookup'],
  Prospect_Code: ['hProspect', 'prospect_lookup'],
  Household_Size: ['iHouseholdSize', 'int_default_1'],
  Bedroom_Choice_1: ['iBedroomChoice1', 'bedroom_choice'],
  Bedroom_Choice_2: ['iBedroomChoice2', 'bedroom_choice'],
  Bedroom_Choice_3: ['iBedroomChoice3', 'bedroom_choice'],
  Comment: ['sComment', 'string'],
  Is_HUD_Mobility_Impaired: ['bHUDMobilityImpaired', 'bool_int'],
  Is_HUD_Hearing_Impaired: ['bHUDHearingImpaired', 'bool_int'],
  Is_HUD_Visually_Impaired: ['bHUDVisuallyImpaired', 'bool_int'],
  HUD_Income_Limit: ['iHUDIncomeLimit', 'int'],
  HUD_RAP236_Eligibility: ['iHUDRAP236Eligibility', 'int'],
  Is_HUD_Displaced: ['bHUDDisplaced', 'bool_int'],
  TC_Special_Needs: ['sTCSpecialNeeds', 'string'],
  TC_Percent_AMGI: ['dTCPctAMGI', 'decimal'],
  Is_RD_Displaced_Priority: ['bRDDisplacedPriority', 'bool_int'],
  Is_RD_Requires_Handicap_Unit: ['bRDRequiresHandicapUnit', 'bool_int'],
  Is_RD_RA_Eligible: ['bRDRAEligible', 'bool_int'],
  Is_RD_Congregate_Eligible: ['bRDCongregateEligible', 'bool_int'],
  RD_Priority_Type: ['iRDPriorityType', 'int'],
  RD_Income_Limit: ['iRDIncomeLimit', 'int'],
  Ethnicity: ['sEthnicity', 'string'],
  Gender: ['sGender', 'string'],
  Is_Race_White: ['bRaceWhite', 'bool_int'],
  Is_Race_Black: ['bRaceBlack', 'bool_int'],
  Is_Race_Asian: ['bRaceAsian', 'bool_int'],
  Is_Race_Pacific_Islander: ['bRacePacificIslander', 'bool_int'],
  Is_Race_Native_American: ['bRaceNativeAmerican', 'bool_int'],
  Is_Race_Other: ['bRaceOther', 'bool_int'],
  Is_Race_Declined: ['bRaceDeclined', 'bool_int'],
  RD_Race_Determination_Code: ['sRDRaceDeterminationCode', 'string'],
  Total_Annual_Income: ['dTotalAnnualIncome', 'decimal'],
  hmWaitlistProspect_Id: ['sExtReference', 'string']
};

export const WL_DATE_ETL_MAP: Record<string, [string, SqlValueKind]> = {
  Prospect_Code: ['_prospect_validate', 'skip'],
  Contact_Type: ['iContactType', 'int'],
  Contact_Date_Time: ['dtContact', 'datetime'],
  Contact_Date: ['_skip_contact_date', 'skip'],
  Status: ['iStatus', 'status_from_contact'],
  Comment: ['sComment', 'string'],
  hmWaitlistDates_Id: ['sExtReference', 'string'],
  hmWaitlistProspect_Id: ['hWaitlistProspect', 'wl_prospect_lookup']
};

export const WL_PROP_ETL_MAP: Record<string, [string, SqlValueKind]> = {
  Property_Code: ['hProperty', 'property_lookup'],
  Prospect_Code: ['hProspect', 'prospect_lookup'],
  hmWaitlistProspectProperties_Id: ['sExtReference', 'string'],
  hmWaitlistProspect_Id: ['hWaitlistProspect', 'wl_prospect_lookup']
};

/** ETL_Affordable_WaitlistPreference.CSV → WLPREFERENCE */
export const WL_MASTER_PREF_ETL_MAP: Record<string, [string, SqlValueKind]> = {
  Preference_Code: ['SCODE', 'string'],
  Description: ['SDESC', 'string'],
  Preference_Type: ['SPREFERENCETYPE', 'string'],
  Long_Desc: ['sLongDesc', 'string'],
  WLPreference_Id: ['sExtReference', 'string']
};

/** ETL_Affordable_WaitlistPropertyPreference.CSV → hmWaitlistPropertyPreference (708: wlPreference_Id mandatory) */
export const WL_PROPERTY_PREF_ETL_MAP: Record<string, [string, SqlValueKind]> = {
  Property_Code: ['hProperty', 'property_lookup'],
  Waitlist_Preference_Code: ['_export_only', 'skip'],
  wlPreference_Id: ['hPreference', 'wl_preference_lookup'],
  Weight: ['iWeight', 'int'],
  hmWaitlistPropertyPreference_Id: ['sExtReference', 'string']
};

/** ETL_Affordable_WaitlistProspectPreference.CSV → hmWaitlistProspectPreference */
export const WL_PROSPECT_PREF_ETL_MAP: Record<string, [string, SqlValueKind]> = {
  Property_Code: ['_property_validate', 'skip'],
  Prospect_Code: ['hProspect', 'prospect_lookup'],
  Preference_Code: ['_export_only', 'skip'],
  wlPreference_Id: ['hPreference', 'wl_preference_lookup'],
  hmWaitlistProspect_Id: ['hWaitlistProspect', 'wl_prospect_lookup'],
  hmWaitlistProspectPreference_Id: ['sExtReference', 'string']
};

export const BEDROOM_NOT_SELECTED = -1;
export const BEDROOM_MIN = 0;
export const BEDROOM_MAX = 9;
export const BEDROOM_CHOICE_COLUMNS = ['Bedroom_Choice_1', 'Bedroom_Choice_2', 'Bedroom_Choice_3'] as const;
