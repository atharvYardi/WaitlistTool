import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbAlert, NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { YardiControlModule, YardiToasterService } from 'yardi-angular-framework-bootstrap';
import { WaitlistStateService } from '../../../services/waitlist-state.service';
import { AffWaitlistButtonsComponent } from '../../../common/components/aff-waitlist-buttons/aff-waitlist-buttons.component';
import { openDuplicateApplicantsDialog } from '../duplicate-applicants-dialog.component';
import { REVIEW_DUPLICATES_URL, VERIFY_DATA_URL } from '../generate-etl.urls';

/** Last step: optional Waitlist Bulk Import Package, then Create ETL Files. Locked until Verify Data passes. */
@Component({
  selector: 'app-create-etl',
  standalone: true,
  imports: [RouterLink, FormsModule, FaIconComponent, NgbAlert, NgbTooltip, YardiControlModule, AffWaitlistButtonsComponent],
  templateUrl: './create-etl.component.html'
})
export class CreateEtlComponent {
  private readonly router = inject(Router);
  private readonly modal = inject(NgbModal);
  private readonly toaster = inject(YardiToasterService);
  readonly state = inject(WaitlistStateService);

  readonly verifyUrl = VERIFY_DATA_URL;
  isGenerating = false;
  /** Set when Create ETL Files is clicked with the package on but Case ID or Created By empty. */
  showPackageErrors = false;

  readonly reviewUrl = REVIEW_DUPLICATES_URL;

  get duplicateCount(): number {
    return this.state.pendingDuplicates().length;
  }

  setPackageEnabled(on: boolean): void {
    this.state.updatePackageField('writeWithEtl', on);
    if (!on) {
      this.showPackageErrors = false;
    }
  }

  onPackageFieldChange(field: 'caseId' | 'createdBy' | 'clientId' | 'clientName', event: Event): void {
    this.state.updatePackageField(field, (event.target as HTMLInputElement).value);
  }

  goBack(): void {
    this.router.navigate([REVIEW_DUPLICATES_URL]);
  }

  async createCsvFiles(): Promise<void> {
    if (!this.state.canCreateEtl()) {
      return;
    }
    if (this.state.writePackageWithEtl() && !this.packageDetailsComplete()) {
      this.showPackageErrors = true;
      return;
    }

    if (this.duplicateCount) {
      const choice = await openDuplicateApplicantsDialog(this.modal);
      if (choice === 'review') {
        this.router.navigate([REVIEW_DUPLICATES_URL]);
      }
      if (choice !== 'continue') {
        return;
      }
    }

    this.isGenerating = true;
    try {
      if (await this.state.createCsvFiles()) {
        this.toaster.success('', 'ETL files have been created successfully.');
      } else {
        const last = [...this.state.summaryLogs()].reverse().find(e => e.status === 'error' || e.status === 'warning');
        if (last) {
          this.toaster.error('', last.message);
        }
      }
    } finally {
      this.isGenerating = false;
    }
  }

  packageDetailsComplete(): boolean {
    return !!this.state.packageCaseId().trim() && !!this.state.packageCreatedBy().trim();
  }
}
