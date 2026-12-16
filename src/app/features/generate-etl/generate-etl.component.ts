import { Component, effect, inject, input } from '@angular/core';
import { ISidenavRouteTabItem, LayoutModule } from 'yardi-angular-framework-bootstrap';
import { WaitlistStateService } from '../../services/waitlist-state.service';
import { BreadcrumbComponent } from '../../layout/breadcrumb/breadcrumb.component';
import { CREATE_ETL_URL, REVIEW_DUPLICATES_URL, VERIFY_DATA_URL } from './generate-etl.urls';

/** `LayoutModule` also exports the framework `breadcrumb`, which clashes with the local one, so it stays in here. */
@Component({
  selector: 'app-sidenav-route',
  standalone: true,
  imports: [LayoutModule],
  template: `<yardi-sidenav-route [tabs]="tabs()"></yardi-sidenav-route>`
})
export class SidenavRouteComponent {
  readonly tabs = input.required<ISidenavRouteTabItem[]>();
}

/**
 * The steps in a side menu, the same frame CM uses for Reports (`affreportingmenu.component.html`:
 * `.page-header-section` title, then `yardi-sidenav-route` with one child route per tab).
 */
@Component({
  selector: 'app-generate-etl',
  standalone: true,
  imports: [SidenavRouteComponent, BreadcrumbComponent],
  template: `
    <breadcrumb></breadcrumb>
    <div class="page-header-section">
      <div class="page-header d-flex">
        <h1 class="page-title">Generate ETL</h1>
      </div>
    </div>
    <app-sidenav-route [tabs]="tabs" />
  `
})
export class GenerateEtlComponent {
  private readonly state = inject(WaitlistStateService);

  readonly tabs: ISidenavRouteTabItem[] = [
    { tabName: 'VerifyData', active: true, title: 'Verify Data', icon: 'clipboard-check', url: VERIFY_DATA_URL },
    { tabName: 'ReviewDuplicates', title: 'Review Duplicates', icon: 'users', url: REVIEW_DUPLICATES_URL },
    { tabName: 'CreateEtlFiles', title: 'Create ETL Files', icon: 'file-export', url: CREATE_ETL_URL }
  ];

  constructor() {
    effect(() => {
      const pending = this.state.pendingDuplicates().length;
      const review = this.tabs[1];
      review.subIcon = pending ? 'exclamation-triangle' : undefined;
      review.subIconAriaLabel = pending ? `${pending} to review` : undefined;
      review.tooltip = pending ? `${pending} possible duplicate ${pending === 1 ? 'name' : 'names'} to review` : undefined;
    });
    effect(() => {
      const locked = !this.state.canCreateEtl();
      const create = this.tabs[2];
      create.subIcon = locked ? 'lock' : undefined;
      create.subIconAriaLabel = locked ? 'Locked until Verify Data passes' : undefined;
      create.tooltip = locked ? 'Run Verify Data first. Every property must pass.' : undefined;
    });
  }
}
