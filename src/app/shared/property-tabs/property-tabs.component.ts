import { Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { YardiControlModule } from 'yardi-angular-framework-bootstrap';
import { PropertyBundle } from '../../models/waitlist.models';
import { getNonEmptyImportRows, getNonEmptyPreferences } from '../../utils/property-bundle.utils';

type PropertyListFilter = 'all' | 'issues' | 'verified';

/** Row view-model for one entry of the property select. */
interface PropertyOption {
  index: number;
  label: string;
}

/**
 * Property switcher: a filterable dropdown with previous/next buttons, so the layout is the same for one
 * property or hundreds.
 */
@Component({
  selector: 'app-property-tabs',
  standalone: true,
  imports: [FaIconComponent, FormsModule, NgbTooltip, YardiControlModule],
  templateUrl: './property-tabs.component.html',
  styleUrl: './property-tabs.component.scss'
})
export class PropertyTabsComponent {
  /**
   * Backed by a signal so the computed lists below stay in sync when the parent passes a new bundles
   * array. The state service replaces arrays immutably.
   */
  private readonly bundlesSignal = signal<PropertyBundle[]>([]);

  @Input({ required: true })
  set bundles(value: PropertyBundle[]) {
    this.bundlesSignal.set(value ?? []);
  }
  get bundles(): PropertyBundle[] {
    return this.bundlesSignal();
  }

  @Input({ required: true }) activeIndex = 0;
  @Input() showAddProperty = true;
  @Input() showRemoveProperty = true;
  @Input() showToolbar = true;
  @Input() toolbarTitle = 'Property';
  @Output() activeIndexChange = new EventEmitter<number>();
  @Output() addProperty = new EventEmitter<void>();
  @Output() removeProperty = new EventEmitter<number>();

  readonly listFilter = signal<PropertyListFilter>('all');

  readonly issuesCount = computed(() => this.bundlesSignal().filter(b => b.errorCount > 0).length);

  readonly verifiedCount = computed(
    () => this.bundlesSignal().filter(b => b.isValid === true).length
  );

  readonly filterOptions = computed(() => [
    { id: 'all', name: `All (${this.bundlesSignal().length})` },
    { id: 'issues', name: `Issues (${this.issuesCount()})`, disabled: this.issuesCount() === 0 },
    { id: 'verified', name: `Verified (${this.verifiedCount()})`, disabled: this.verifiedCount() === 0 }
  ]);

  /**
   * Options for the dropdown. Labels start with the property code so ng-select type-ahead (typing while
   * the list is open) marks the matching property. The active property is always kept so the dropdown
   * never shows blank.
   */
  readonly options = computed<PropertyOption[]>(() => {
    const filter = this.listFilter();
    const result: PropertyOption[] = [];
    this.bundlesSignal().forEach((bundle, index) => {
      if (index !== this.activeIndex) {
        if (filter === 'issues' && bundle.errorCount === 0) return;
        if (filter === 'verified' && bundle.isValid !== true) return;
      }
      result.push({
        index,
        label: `${bundle.propertyCode} (${this.importRowCount(bundle)} rows, ${this.statusLabel(bundle)})`
      });
    });
    return result;
  });

  selectTab(index: number): void {
    this.activeIndexChange.emit(index);
  }

  onPropertyPicked(index: number | null): void {
    if (index !== null && index !== undefined && index !== this.activeIndex) {
      this.selectTab(Number(index));
    }
  }

  selectPrevious(): void {
    if (this.activeIndex > 0) this.selectTab(this.activeIndex - 1);
  }

  selectNext(): void {
    if (this.activeIndex < this.bundles.length - 1) this.selectTab(this.activeIndex + 1);
  }

  importRowCount(bundle: PropertyBundle): number {
    return getNonEmptyImportRows(bundle.importRows).length;
  }

  preferenceRowCount(bundle: PropertyBundle): number {
    return getNonEmptyPreferences(bundle.preferences).length;
  }

  statusLabel(bundle: PropertyBundle): string {
    if (bundle.errorCount > 0) {
      return `${bundle.errorCount} issue(s)`;
    }
    if (bundle.isValid === true) {
      return 'Verified';
    }
    if (bundle.isValid === false) {
      return 'Needs review';
    }
    return 'Not verified';
  }

  onAddProperty(): void {
    this.addProperty.emit();
  }

  onRemoveActiveProperty(): void {
    if (!this.canRemoveProperty()) {
      return;
    }
    this.removeProperty.emit(this.activeIndex);
  }

  canRemoveProperty(): boolean {
    return this.showRemoveProperty && this.bundles.length > 1;
  }

  get activeBundle(): PropertyBundle | undefined {
    return this.bundles[this.activeIndex];
  }
}
