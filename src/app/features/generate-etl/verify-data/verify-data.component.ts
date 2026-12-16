import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { YardiControlModule, YardiToasterService } from 'yardi-angular-framework-bootstrap';
import { FIRST_CONTACT_TYPES } from '../../../models/column-definitions';
import { ImportSettings } from '../../../models/waitlist.models';
import { WaitlistStateService } from '../../../services/waitlist-state.service';
import { MidnightFixComponent } from '../../../shared/midnight-fix/midnight-fix.component';
import { VerifyDataBulkFixesComponent } from '../../../shared/verify-data-bulk-fixes/verify-data-bulk-fixes.component';
import { BannerComponent } from '../../../common/components/banner/banner.component';
import { AffWaitlistButtonsComponent } from '../../../common/components/aff-waitlist-buttons/aff-waitlist-buttons.component';
import { ResultsLogComponent } from '../../results-log/results-log.component';
import { CREATE_ETL_URL, REVIEW_DUPLICATES_URL, SOURCE_DATA_URL } from '../generate-etl.urls';

/** Step 1: Import Settings per property, Verify Data across all properties, then the Results Log. */
@Component({
  selector: 'app-verify-data',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    NgbTooltip,
    YardiControlModule,
    MidnightFixComponent,
    VerifyDataBulkFixesComponent,
    BannerComponent,
    AffWaitlistButtonsComponent,
    ResultsLogComponent
  ],
  templateUrl: './verify-data.component.html'
})
export class VerifyDataComponent {
  private readonly router = inject(Router);
  private readonly toaster = inject(YardiToasterService);
  readonly state = inject(WaitlistStateService);

  readonly contactTypeItems = FIRST_CONTACT_TYPES.map(type => ({ id: type, name: type }));
  readonly propertyItems = computed(() =>
    this.state.propertyBundles().map((bundle, index) => ({ id: index, name: bundle.propertyCode }))
  );
  isVerifying = false;

  get busy(): boolean {
    return this.isVerifying || this.state.isVerifying();
  }

  get issuePropertyCount(): number {
    return this.state.propertyBundles().filter(b => b.isValid === false || b.errorCount > 0).length;
  }

  get duplicateCount(): number {
    return this.state.pendingDuplicates().length;
  }

  get duplicateLabel(): string {
    const count = this.duplicateCount;
    return count === 1
      ? '1 possible duplicate name to review.'
      : `${count} possible duplicate names to review.`;
  }

  onSettingChange(field: keyof ImportSettings, event: Event): void {
    this.state.updateImportSetting(field, (event.target as HTMLInputElement).value);
  }

  async verifyData(): Promise<void> {
    this.isVerifying = true;
    try {
      this.notifyVerifyResult(await this.state.verifyData());
    } finally {
      this.isVerifying = false;
    }
  }

  onMidnightFixed(): void {
    this.toaster.success('', 'Midnight times have been updated successfully.');
    this.notifyVerifyResult(this.state.canCreateEtl());
  }

  onBulkDataFixed(): void {
    this.toaster.success('', 'Waitlist data has been updated and verified again.');
    this.notifyVerifyResult(this.state.canCreateEtl());
  }

  reviewDuplicates(): void {
    this.router.navigate([REVIEW_DUPLICATES_URL]);
  }

  goBack(): void {
    this.router.navigate([SOURCE_DATA_URL]);
  }

  goNext(): void {
    this.router.navigate([this.duplicateCount ? REVIEW_DUPLICATES_URL : CREATE_ETL_URL]);
  }

  private notifyVerifyResult(ok: boolean): void {
    if (!this.state.hasImportData()) {
      return;
    }
    if (ok && this.duplicateCount) {
      this.toaster.warning('', 'Data has been verified with possible duplicate applicants. Compare them on Review Duplicates.');
    } else if (ok) {
      this.toaster.success('', 'Data has been verified successfully.');
    } else {
      this.toaster.error('', 'Please correct the highlighted fields');
    }
  }
}
