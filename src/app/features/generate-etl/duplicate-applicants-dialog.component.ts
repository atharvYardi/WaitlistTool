import { Component, inject } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbActiveModal, NgbAlert, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { WaitlistStateService } from '../../services/waitlist-state.service';

export type DuplicateDialogResult = 'continue' | 'review' | false;

/** Shown before the ETL files are created while possible duplicate names are still not reviewed. */
@Component({
  selector: 'app-duplicate-applicants-dialog',
  standalone: true,
  imports: [FaIconComponent, NgbAlert],
  template: `
    <div class="modal-header">
      <h1 class="modal-title">Duplicates Not Reviewed</h1>
      <button type="button" class="btn close" aria-label="Close" (click)="modal.dismiss()">
        <fa-icon [icon]="['far', 'times']"></fa-icon>
      </button>
    </div>
    <div class="modal-body">
      <ngb-alert [dismissible]="false" type="warning">
        <fa-icon class="mr-2" [icon]="['fas', 'exclamation-triangle']"></fa-icon>
        These names are on more than one row. Every row is exported unless you remove it.
      </ngb-alert>
      <div class="table-responsive">
        <table class="table mb-0">
          <thead>
            <tr>
              @if (state.isMultiProperty()) {
                <th scope="col">Property</th>
              }
              <th scope="col">First Name</th>
              <th scope="col">Last Name</th>
              <th scope="col">Rows</th>
            </tr>
          </thead>
          <tbody>
            @for (group of state.pendingDuplicates(); track group.key) {
              <tr>
                @if (state.isMultiProperty()) {
                  <td>{{ group.propertyCode }}</td>
                }
                <td>{{ group.firstName }}</td>
                <td>{{ group.lastName }}</td>
                <td>{{ group.gridRows.join(', ') }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-light" (click)="modal.dismiss()">Cancel</button>
      <button type="button" class="btn btn-light" (click)="modal.close('review')">Review Duplicates</button>
      <button type="button" class="btn btn-primary" (click)="modal.close('continue')">Create Anyway</button>
    </div>
  `
})
export class DuplicateApplicantsDialogComponent {
  readonly modal = inject(NgbActiveModal);
  readonly state = inject(WaitlistStateService);
}

export async function openDuplicateApplicantsDialog(modal: NgbModal): Promise<DuplicateDialogResult> {
  const ref = modal.open(DuplicateApplicantsDialogComponent, { size: 'lg' });
  try {
    const result = await ref.result;
    return result === 'continue' || result === 'review' ? result : false;
  } catch {
    return false;
  }
}
