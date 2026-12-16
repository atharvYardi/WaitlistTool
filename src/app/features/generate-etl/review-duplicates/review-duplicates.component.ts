import { Component, TemplateRef, ViewChild, computed, inject, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { YardiToasterService } from 'yardi-angular-framework-bootstrap';
import { ColumnDef, IMPORT_COLUMN_DEFS } from '../../../models/column-definitions';
import { DuplicateApplicantGroup, ImportRow } from '../../../models/waitlist.models';
import { WaitlistStateService } from '../../../services/waitlist-state.service';
import { AffWaitlistButtonsComponent } from '../../../common/components/aff-waitlist-buttons/aff-waitlist-buttons.component';
import { BannerComponent } from '../../../common/components/banner/banner.component';
import { DisableNumberInputWheelDirective } from '../../../shared/disable-number-input-wheel.directive';
import { compareFields, DuplicateMatch, duplicateMatch, importFieldValue } from '../../../utils/duplicate-review.utils';
import { toDatetimeLocal } from '../../../utils/date-utils';
import { CREATE_ETL_URL, VERIFY_DATA_URL } from '../generate-etl.urls';

interface ReviewGroup {
  group: DuplicateApplicantGroup;
  rows: ImportRow[];
  match: DuplicateMatch;
  reviewed: boolean;
}

export const MATCH_LABELS: Record<DuplicateMatch, string> = {
  identical: 'All Fields Match',
  'same-date': 'Same Application Date',
  'some-dates': 'Some Dates Match',
  'different-dates': 'Different Application Dates'
};

const COLUMN_BY_KEY = new Map(IMPORT_COLUMN_DEFS.map(col => [col.key, col]));

/**
 * Side-by-side comparison of applicants with the same First Name and Last Name (layout from CM
 * `aff-cert-compare`: one column per record, differences highlighted). Per name the user removes rows, edits
 * them in place (saved to Waitlist Data), or skips the name.
 */
@Component({
  selector: 'app-review-duplicates',
  standalone: true,
  imports: [FaIconComponent, NgbTooltip, AffWaitlistButtonsComponent, BannerComponent],
  templateUrl: './review-duplicates.component.html',
  styleUrl: './review-duplicates.component.scss'
})
export class ReviewDuplicatesComponent {
  private readonly router = inject(Router);
  private readonly modal = inject(NgbModal);
  private readonly toaster = inject(YardiToasterService);
  readonly state = inject(WaitlistStateService);

  readonly matchLabels = MATCH_LABELS;
  readonly differencesOnly = signal(false);
  readonly showReviewed = signal(true);
  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly confirmText = signal('');
  private readonly selectedKey = signal<string | null>(null);
  private editedWhileVerified = false;

  @ViewChild('confirmModal') confirmModal?: TemplateRef<unknown>;

  readonly groups = computed<ReviewGroup[]>(() => {
    const bundles = this.state.propertyBundles();
    return this.state.duplicateApplicants().map(group => {
      const rows = group.rowIndices.map(i => bundles[group.propertyIndex].importRows[i]);
      return { group, rows, match: duplicateMatch(rows), reviewed: this.state.isDuplicateReviewed(group) };
    });
  });

  readonly visibleGroups = computed(() =>
    this.showReviewed() ? this.groups() : this.groups().filter(g => !g.reviewed)
  );

  readonly counts = computed(() => {
    const groups = this.groups();
    return { total: groups.length, pending: groups.filter(g => !g.reviewed).length };
  });

  readonly selected = computed<ReviewGroup | null>(() => {
    const groups = this.groups();
    const key = this.selectedKey();
    return groups.find(g => g.group.key === key) ?? groups.find(g => !g.reviewed) ?? groups[0] ?? null;
  });

  /** Keep checkbox per row; every row starts kept. */
  readonly keep = linkedSignal<ReviewGroup | null, boolean[]>({
    source: this.selected,
    computation: group => (group ? group.rows.map(() => true) : [])
  });

  readonly fields = computed(() => {
    const group = this.selected();
    if (!group) return [];
    const fields = compareFields(group.rows, this.editing());
    return this.differencesOnly() ? fields.filter(f => f.differs) : fields;
  });

  readonly differenceCount = computed(() => {
    const group = this.selected();
    return group ? compareFields(group.rows).filter(f => f.differs).length : 0;
  });

  readonly removeCount = computed(() => this.keep().filter(k => !k).length);

  select(group: ReviewGroup): void {
    if (this.editing()) void this.finishEditing();
    this.selectedKey.set(group.group.key);
  }

  column(key: string): ColumnDef {
    return COLUMN_BY_KEY.get(key)!;
  }

  /** Value for an edit control (datetime-local format for date columns). */
  editValue(row: ImportRow, key: string): string {
    const raw = importFieldValue(row, key);
    return this.column(key).type === 'date' ? toDatetimeLocal(raw) : raw;
  }

  toggleKeep(index: number): void {
    this.keep.update(list => list.map((k, i) => (i === index ? !k : k)));
  }

  startEditing(): void {
    this.editedWhileVerified = false;
    this.editing.set(true);
  }

  /** Saved straight to the property's Applicants grid; changing a name can end the match. */
  onEdit(item: ReviewGroup, rowPosition: number, key: string, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    if (value === this.editValue(item.rows[rowPosition], key)) return;
    this.editedWhileVerified ||= this.state.workflowStats().hasValidated;
    this.selectedKey.set(item.group.key);
    this.state.updateImportRowAt(item.group.propertyIndex, item.group.rowIndices[rowPosition], key, value);
  }

  /** Leaving edit mode verifies again when the data had been verified, so status and highlights stay current. */
  async finishEditing(): Promise<void> {
    this.editing.set(false);
    if (!this.editedWhileVerified) return;
    this.editedWhileVerified = false;
    this.busy.set(true);
    try {
      await this.state.verifyData([{ message: 'Rows edited on Review Duplicates; verified again.', status: 'info' }]);
    } finally {
      this.busy.set(false);
    }
    this.toaster.success('', 'Changes saved to Waitlist Data.');
  }

  skip(): void {
    const group = this.selected();
    if (!group) return;
    this.state.keepDuplicateGroup(group.group);
    this.toaster.success('', `${this.name(group)} skipped. All rows stay in the ETL files.`);
    this.selectNextPending(group);
  }

  reopen(): void {
    const group = this.selected();
    if (group) this.state.reopenDuplicateGroup(group.group);
  }

  async removeUnchecked(): Promise<void> {
    const group = this.selected();
    if (!group || !this.confirmModal) return;
    const remove = group.group.rowIndices.filter((_, i) => !this.keep()[i]);
    if (!remove.length || remove.length === group.rows.length) return;
    const rowNums = remove.map(i => group.group.gridRows[group.group.rowIndices.indexOf(i)]).join(', ');
    this.confirmText.set(`Remove row ${rowNums} (${this.name(group)}) from Waitlist Data?`);
    try {
      if ((await this.modal.open(this.confirmModal, { backdrop: 'static' }).result) !== true) return;
    } catch {
      return;
    }
    this.busy.set(true);
    try {
      await this.state.resolveDuplicates([{ group: group.group, removeRowIndices: remove }]);
    } finally {
      this.busy.set(false);
    }
    this.selectedKey.set(null);
    this.toaster.success('', `Removed row ${rowNums} from Waitlist Data.`);
  }

  name(group: ReviewGroup): string {
    return `${group.group.firstName} ${group.group.lastName}`;
  }

  goBack(): void {
    this.router.navigate([VERIFY_DATA_URL]);
  }

  goNext(): void {
    this.router.navigate([CREATE_ETL_URL]);
  }

  private selectNextPending(current: ReviewGroup): void {
    const groups = this.groups();
    const start = groups.findIndex(g => g.group.key === current.group.key);
    const next = [...groups.slice(start + 1), ...groups.slice(0, start)].find(g => !g.reviewed);
    this.selectedKey.set(next?.group.key ?? current.group.key);
  }
}
