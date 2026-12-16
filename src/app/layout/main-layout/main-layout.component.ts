import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  NgbCollapse,
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
  NgbTooltip
} from '@ng-bootstrap/ng-bootstrap';
import { filter } from 'rxjs/operators';
import { WaitlistStateService } from '../../services/waitlist-state.service';
import { HelpService } from '../../services/help.service';
import { HelpTopicId } from '../../features/help/help-content';

interface HeaderMenuItem {
  label: string;
  route: string;
  /** Rendered as a header dropdown, like framework `app-header` menu items with `Children`. */
  children?: HeaderMenuItem[];
}

/**
 * Application shell. Mirrors the markup of the framework `app-header` (header > nav#header.yardi-header)
 * and the CM page frame (header, breadcrumb, content). The framework `app-main` is not used because it
 * requires auth, user profile and menu services that this offline tool does not have.
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    FaIconComponent,
    NgbCollapse,
    NgbDropdown,
    NgbDropdownItem,
    NgbDropdownMenu,
    NgbDropdownToggle,
    NgbTooltip
  ],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss'
})
export class MainLayoutComponent {
  private readonly router = inject(Router);
  readonly state = inject(WaitlistStateService);
  private readonly help = inject(HelpService);

  readonly baseTitle = 'Affordable Waitlist ETL';
  readonly menus: HeaderMenuItem[] = [
    { label: 'Waitlist Data', route: '/source-data' },
    { label: 'Generate ETL', route: '/generate-etl' }
  ];

  isCollapsed = true;

  private readonly currentUrl = signal(this.router.url);

  /** Help opens on the related articles for the page (and Waitlist Data tab) in view. */
  readonly helpTopic = computed<HelpTopicId>(() => {
    const url = this.currentUrl();
    if (url.includes('/source-data')) return this.state.dataTab();
    if (url.includes('/generate-etl')) return 'generate-etl';
    return 'getting-started';
  });

  constructor() {
    this.applyRouteState(this.router.url);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.applyRouteState(this.router.url);
        this.isCollapsed = true;
      });
  }

  get createdByLabel(): string {
    return this.state.packageCreatedBy().trim() || 'User';
  }

  get userInitials(): string {
    const name = this.state.packageCreatedBy().trim();
    if (!name) {
      return '--';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }

  isRouteActive(route: string): boolean {
    return this.router.isActive(route, { paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' });
  }

  toggleMobileMenu(): void {
    this.isCollapsed = !this.isCollapsed;
  }

  /**
   * Header menu links and page tabs keep the framework `:focus` box after a mouse click. Drop focus for
   * mouse clicks only (`detail` is 0 for Enter/Space), so keyboard users keep the focus indicator.
   */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (event.detail === 0) {
      return;
    }
    const link = (event.target as Element | null)?.closest?.('#header .nav-link, .nav-tabs .nav-link');
    if (link instanceof HTMLElement) {
      link.blur();
    }
  }

  openHelp(): void {
    this.isCollapsed = true;
    this.help.open(this.helpTopic());
  }

  skipToMain(): void {
    document.getElementById('maincontent')?.focus({ preventScroll: false });
  }

  private applyRouteState(url: string): void {
    this.currentUrl.set(url);
    document.title = `${this.resolvePageTitle(url)} - ${this.baseTitle}`;
  }

  private resolvePageTitle(url: string): string {
    if (url.includes('/source-data')) return 'Waitlist Data';
    if (url.includes('/generate-etl/create-etl-files')) return 'Create ETL Files';
    if (url.includes('/generate-etl/review-duplicates')) return 'Review Duplicates';
    if (url.includes('/generate-etl')) return 'Verify Data';
    if (url.includes('/help')) return 'Help Center';
    return 'Waitlist Data';
  }
}
