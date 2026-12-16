import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbNav, NgbNavItem, NgbNavLink } from '@ng-bootstrap/ng-bootstrap';
import { PageHeaderPositionModule, SimpleDialogService, YardiToasterService } from 'yardi-angular-framework-bootstrap';
import { firstValueFrom } from 'rxjs';

import { WaitlistDataTab, WaitlistStateService } from '../../services/waitlist-state.service';
import { getNonEmptyPreferences, indexedFilledImportRows } from '../../utils/property-bundle.utils';
import { PropertyTabsComponent } from '../../shared/property-tabs/property-tabs.component';
import { AffWaitlistButtonsComponent } from '../../common/components/aff-waitlist-buttons/aff-waitlist-buttons.component';
import { BreadcrumbComponent } from '../../layout/breadcrumb/breadcrumb.component';
import { ImportDataComponent } from '../import-data/import-data.component';
import { PreferencesComponent } from '../preferences/preferences.component';

interface DataTabDef {
  id: WaitlistDataTab;
  label: string;
}

/**
 * One workspace for everything that is prepared before validation: the applicant rows loaded
 * from Excel and the property preference codes they reference. Both panels stay mounted so
 * scroll position, paging and paste anchors survive switching tabs.
 */
@Component({
  selector: 'app-source-data',
  standalone: true,
  imports: [
    FaIconComponent,
    NgbNav,
    NgbNavItem,
    NgbNavLink,
    PageHeaderPositionModule,
    BreadcrumbComponent,
    AffWaitlistButtonsComponent,
    PropertyTabsComponent,
    ImportDataComponent,
    PreferencesComponent
  ],
  templateUrl: './source-data.component.html'
})
export class SourceDataComponent {
  protected readonly state = inject(WaitlistStateService);
  private readonly router = inject(Router);
  private readonly simpleDialog = inject(SimpleDialogService);
  private readonly toaster = inject(YardiToasterService);

  private readonly applicantsPanel = viewChild(ImportDataComponent);
  private readonly preferencesPanel = viewChild(PreferencesComponent);

  readonly tabs: readonly DataTabDef[] = [
    { id: 'applicants', label: 'Applicants' },
    { id: 'preferences', label: 'Preferences' }
  ];

  /** "Load from Excel" modal (owned by the Applicants panel). */
  readonly importOptionsOpen = signal(false);
  /** Per-tab badges for the active property. */
  readonly badges = computed(() => {
    const bundle = this.state.activeBundle();
    let issues = 0;
    for (const row of bundle.importRows) {
      issues += row.invalidFields?.size ?? 0;
    }
    return {
      applicants: indexedFilledImportRows(bundle.importRows).length,
      preferences: getNonEmptyPreferences(bundle.preferences).length,
      issues
    };
  });

  count(tab: WaitlistDataTab): number {
    return tab === 'applicants' ? this.badges().applicants : this.badges().preferences;
  }

  selectTab(tab: WaitlistDataTab): void {
    this.state.dataTab.set(tab);
  }

  goToGenerateEtl(): void {
    this.router.navigate(['/generate-etl']);
  }

  /** The modal lives in the Applicants panel, so opening it from Preferences switches tabs first. */
  toggleImportOptions(): void {
    if (this.state.dataTab() !== 'applicants') {
      this.selectTab('applicants');
    }
    this.importOptionsOpen.set(true);
  }

  onActivePropertyChange(index: number): void {
    this.state.setActivePropertyIndex(index);
    this.resetGridViews();
  }

  onAddProperty(): void {
    this.state.addProperty();
    this.resetGridViews();
  }

  async onRemoveProperty(index: number): Promise<void> {
    const code = this.state.propertyBundles()[index]?.propertyCode ?? '';
    const confirmed = await firstValueFrom(
      this.simpleDialog.open({
        title: 'Remove Property',
        text: `Remove property ${code} and all of its rows?`,
        okText: 'Remove',
        cancelText: 'Cancel'
      })
    );
    if (confirmed && this.state.removeProperty(index)) {
      this.resetGridViews();
      this.toaster.success('', `Property ${code} has been removed successfully.`);
    }
  }

  private resetGridViews(): void {
    this.applicantsPanel()?.resetGridView();
    this.preferencesPanel()?.resetGridView();
  }
}
