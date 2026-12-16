import { TestBed } from '@angular/core/testing';
import { PackageGenerationService } from './package-generation.service';
import { buildEtlCsv } from '../utils/string-utils';

function minimalEtlSet(overrides: Partial<Record<string, string>> = {}): Record<string, string> {
  const prospect = buildEtlCsv(
    'ResProspects',
    ['Property_Code', 'Ext_Ref_Prospect_Id', 'FirstName', 'LastName'],
    [['home1', 'AFF001', 'A', 'One']]
  );
  const wl = buildEtlCsv(
    'AffWaitlistProspects',
    ['Property_Code', 'Prospect_Code', 'Household_Size', 'Bedroom_Choice_1', 'hmWaitlistProspect_Id'],
    [['home1', 'AFF001', '1', '2', 'AFF001']]
  );
  const dates = buildEtlCsv(
    'AffWaitlistDates',
    ['Contact_Type', 'Contact_Date_Time', 'Status', 'hmWaitlistDates_Id', 'hmWaitlistProspect_Id'],
    [['1', '01/01/2024 12:00:00 PM', '0', 'AFF001-1', 'AFF001']]
  );
  const props = buildEtlCsv(
    'AffWaitlistProspectProperties',
    ['Property_Code', 'Prospect_Code', 'hmWaitlistProspectProperties_Id', 'hmWaitlistProspect_Id'],
    [
      ['home1', 'AFF001', 'AFF001-1', 'AFF001'],
      ['sister9', 'AFF001', 'AFF001-2', 'AFF001']
    ]
  );

  return {
    'ETL_Residential_ResProspects.CSV': prospect,
    'ETL_Affordable_WaitlistProspect.CSV': wl,
    'ETL_Affordable_WaitlistDate.CSV': dates,
    'ETL_Affordable_WaitlistProspectProperty.CSV': props,
    ...overrides
  };
}

describe('PackageGenerationService', () => {
  let service: PackageGenerationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PackageGenerationService);
  });

  it('allows sister property codes on prospect-property rows without failing primary resolution', () => {
    const result = service.generatePackage({
      caseId: '99',
      createdBy: 'tester',
      etlFiles: minimalEtlSet()
    });
    expect(result.propertyCode).toBe('home1');
    expect(result.pkgContent).toContain('sister9');
    expect(result.pkgContent).toMatch(
      /SELECT hMy FROM Property WHERE LTRIM\(RTRIM\(sCode\)\) = 'sister9'/
    );
  });

  it('emits hmWaitlistProspectProperties before hmWaitlistDates (Voyager 708 ETL order)', () => {
    const result = service.generatePackage({
      caseId: '99',
      createdBy: 'tester',
      etlFiles: minimalEtlSet()
    });
    const propsIdx = result.pkgContent.indexOf('/* hmWaitlistProspectProperties');
    const datesIdx = result.pkgContent.indexOf('/* hmWaitlistDates');
    expect(propsIdx).toBeGreaterThan(-1);
    expect(datesIdx).toBeGreaterThan(-1);
    expect(propsIdx).toBeLessThan(datesIdx);
  });

  it('uses concise package NOTES (no internal ETL commentary)', () => {
    const result = service.generatePackage({
      caseId: '99',
      createdBy: 'tester',
      etlFiles: minimalEtlSet()
    });
    expect(result.pkgContent).toContain('Package is case specific');
    expect(result.pkgContent).not.toContain('708 ETL2');
    expect(result.pkgContent).toContain('\r\n');
  });

  it('resolves prospects by sExtReference or sCode like ETL708 GetProspectID', () => {
    const result = service.generatePackage({
      caseId: '99',
      createdBy: 'tester',
      etlFiles: minimalEtlSet()
    });
    expect(result.pkgContent).toContain('LTRIM(RTRIM(LOWER(sCode)))');
    expect(result.pkgContent).toContain('SELECT sExtReference, sCode, hMy');
  });

  it('documents skipped tenant rows when ResTenants CSV is present', () => {
    const tenants = buildEtlCsv(
      'ResTenants',
      ['Property_Code', 'Ext_Ref_Tenant_Id', 'First_Name', 'Last_Name', 'Status'],
      [['home1', 'AFF001', 'A', 'One', '0']]
    );
    const result = service.generatePackage({
      caseId: '99',
      createdBy: 'tester',
      etlFiles: minimalEtlSet({ 'ETL_Residential_ResTenants.CSV': tenants })
    });
    expect(result.pkgContent).toContain('NOT applied by this package');
  });

  it('allows empty ResProspects when linking waitlist to existing Voyager prospects by Prospect_Code (sCode)', () => {
    const emptyRes = buildEtlCsv('ResProspects', ['Property_Code', 'Ext_Ref_Prospect_Id', 'FirstName', 'LastName'], []);
    const result = service.generatePackage({
      caseId: '99',
      createdBy: 'tester',
      etlFiles: minimalEtlSet({ 'ETL_Residential_ResProspects.CSV': emptyRes })
    });
    expect(result.prospectCount).toBe(0);
    expect(result.pkgContent).toContain('Prospect INSERTs : None');
    expect(result.pkgContent).toContain('#Temp_Backup_Prospect_');
    expect(result.pkgContent).toContain('LTRIM(RTRIM(LOWER(sCode)))');
  });

  it('skips Prospect INSERT and PersonCode when ResProspects row has Prospect_Code (existing guest)', () => {
    const resWithCode = buildEtlCsv(
      'ResProspects',
      ['Property_Code', 'Prospect_Code', 'Ext_Ref_Prospect_Id', 'FirstName', 'LastName'],
      [['home1', 'p0099999', 'AFF_EXIST', 'Skip', 'Insert']]
    );
    const wl = buildEtlCsv(
      'AffWaitlistProspects',
      ['Property_Code', 'Prospect_Code', 'Household_Size', 'Bedroom_Choice_1', 'hmWaitlistProspect_Id'],
      [['home1', 'p0099999', '1', '2', 'WL1']]
    );
    const dates = buildEtlCsv(
      'AffWaitlistDates',
      ['Contact_Type', 'Contact_Date_Time', 'Status', 'hmWaitlistDates_Id', 'hmWaitlistProspect_Id'],
      [['1', '01/01/2024 12:00:00 PM', '0', 'WL1-1', 'WL1']]
    );
    const props = buildEtlCsv(
      'AffWaitlistProspectProperties',
      ['Property_Code', 'Prospect_Code', 'hmWaitlistProspectProperties_Id', 'hmWaitlistProspect_Id'],
      [['home1', 'p0099999', 'WL1-PP', 'WL1']]
    );
    const result = service.generatePackage({
      caseId: '98',
      createdBy: 'tester',
      etlFiles: {
        'ETL_Residential_ResProspects.CSV': resWithCode,
        'ETL_Affordable_WaitlistProspect.CSV': wl,
        'ETL_Affordable_WaitlistDate.CSV': dates,
        'ETL_Affordable_WaitlistProspectProperty.CSV': props
      }
    });
    expect(result.prospectCount).toBe(0);
    expect(result.pkgContent).not.toMatch(/INSERT INTO Prospect\b/);
    expect(result.pkgContent).not.toContain('#TmpMissingProspectCode');
    expect(result.pkgContent).toContain('hmWaitlistProspect');
  });

  it('links hmWaitlistProspectProperties to an existing prospect by sCode on home and sister rows', () => {
    const emptyRes = buildEtlCsv('ResProspects', ['Property_Code', 'Ext_Ref_Prospect_Id', 'FirstName', 'LastName'], []);
    const wl = buildEtlCsv(
      'AffWaitlistProspects',
      ['Property_Code', 'Prospect_Code', 'Household_Size', 'Bedroom_Choice_1', 'hmWaitlistProspect_Id'],
      [['home1', 'p0053008', '1', '2', 'WL1']]
    );
    const props = buildEtlCsv(
      'AffWaitlistProspectProperties',
      ['Property_Code', 'Prospect_Code', 'hmWaitlistProspectProperties_Id', 'hmWaitlistProspect_Id'],
      [
        ['home1', 'p0053008', 'WL1-1', 'WL1'],
        ['sister9', 'p0053008', 'WL1-2', 'WL1']
      ]
    );
    const result = service.generatePackage({
      caseId: '97',
      createdBy: 'tester',
      etlFiles: minimalEtlSet({
        'ETL_Residential_ResProspects.CSV': emptyRes,
        'ETL_Affordable_WaitlistProspect.CSV': wl,
        'ETL_Affordable_WaitlistProspectProperty.CSV': props
      })
    });
    const propLines = result.pkgContent.split('\r\n').filter(l => l.startsWith('INSERT INTO hmWaitlistProspectProperties'));
    expect(propLines.length).toBe(2);
    for (const line of propLines) {
      expect(line).toContain("LTRIM(RTRIM(LOWER(sCode))) = LTRIM(RTRIM(LOWER('p0053008')))");
      expect(line).not.toContain("WHERE sExtReference = 'p0053008'");
    }
  });
});
