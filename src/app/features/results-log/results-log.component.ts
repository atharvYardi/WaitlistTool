import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import { YardiControlModule } from 'yardi-angular-framework-bootstrap';
import { SummaryLogEntry } from '../../models/waitlist.models';
import { WaitlistStateService } from '../../services/waitlist-state.service';
import { BannerComponent } from '../../common/components/banner/banner.component';
import { FitViewportHeightDirective } from '../../shared/fit-viewport-height.directive';

type LogType = NonNullable<SummaryLogEntry['status']>;

interface LogRow {
  timestamp: Date;
  type: LogType;
  property: string;
  message: string;
}

const TYPE_LABELS: Record<LogType, string> = {
  error: 'Error',
  warning: 'Warning',
  success: 'Success',
  info: 'Info'
};

/** Messages logged for one property start with `[CODE] `. */
const PROPERTY_PREFIX = /^\[([^\]]+)\]\s*/;

/** Read-only log of Verify Data, Create ETL Files and import results (newest first), shown on Verify Data. */
@Component({
  selector: 'app-results-log',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    FaIconComponent,
    NgbPagination,
    YardiControlModule,
    BannerComponent,
    FitViewportHeightDirective
  ],
  templateUrl: './results-log.component.html'
})
export class ResultsLogComponent {
  readonly state = inject(WaitlistStateService);

  readonly pageSizeOptions = [10, 25, 50, 100];
  readonly pageSize = signal(100);
  readonly page = signal(1);
  readonly typeFilter = signal<LogType | 'all'>('all');
  readonly propertyFilter = signal<string>('all');
  readonly messageFilter = signal('');

  readonly rows = computed<LogRow[]>(() =>
    this.state
      .summaryLogs()
      .map(entry => {
        const match = PROPERTY_PREFIX.exec(entry.message);
        return {
          timestamp: entry.timestamp,
          type: entry.status ?? 'info',
          property: match ? match[1] : '',
          message: match ? entry.message.slice(match[0].length) : entry.message
        };
      })
      .reverse()
  );

  readonly typeOptions = computed(() => {
    const rows = this.rows();
    const count = (type: LogType) => rows.filter(r => r.type === type).length;
    return [
      { id: 'all', name: `All (${rows.length})` },
      ...(Object.keys(TYPE_LABELS) as LogType[]).map(type => ({
        id: type,
        name: `${TYPE_LABELS[type]} (${count(type)})`,
        disabled: count(type) === 0
      }))
    ];
  });

  readonly propertyOptions = computed(() => {
    const codes = [...new Set(this.rows().map(r => r.property).filter(Boolean))].sort();
    return [{ id: 'all', name: 'All Properties' }, ...codes.map(code => ({ id: code, name: code }))];
  });

  readonly filteredRows = computed(() => {
    const type = this.typeFilter();
    const property = this.propertyFilter();
    const text = this.messageFilter().trim().toLowerCase();
    return this.rows().filter(
      r =>
        (type === 'all' || r.type === type) &&
        (property === 'all' || r.property === property) &&
        (!text || r.message.toLowerCase().includes(text))
    );
  });

  readonly pagedRows = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    return this.filteredRows().slice(start, start + this.pageSize());
  });

  readonly hasFilters = computed(
    () => this.typeFilter() !== 'all' || this.propertyFilter() !== 'all' || this.messageFilter().trim() !== ''
  );

  typeLabel(type: LogType): string {
    return TYPE_LABELS[type];
  }

  typeIcon(type: LogType): IconProp {
    switch (type) {
      case 'success':
        return ['fas', 'check-circle'];
      case 'error':
      case 'warning':
        return ['fas', 'exclamation-triangle'];
      default:
        return ['far', 'info-circle'];
    }
  }

  typeClass(type: LogType): string {
    return type === 'error' ? 'text-danger' : type === 'info' ? 'text-info' : `text-${type}`;
  }

  setTypeFilter(value: LogType | 'all' | null): void {
    this.typeFilter.set(value ?? 'all');
    this.page.set(1);
  }

  setPropertyFilter(value: string | null): void {
    this.propertyFilter.set(value ?? 'all');
    this.page.set(1);
  }

  setMessageFilter(value: string): void {
    this.messageFilter.set(value);
    this.page.set(1);
  }

  setPageSize(event: Event): void {
    this.pageSize.set(Number((event.target as HTMLSelectElement).value));
    this.page.set(1);
  }

  clearFilters(): void {
    this.typeFilter.set('all');
    this.propertyFilter.set('all');
    this.messageFilter.set('');
    this.page.set(1);
  }
}
