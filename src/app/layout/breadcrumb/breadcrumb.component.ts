import { Component, inject, signal } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs/operators';

interface Crumb {
  label: string;
  url: string;
}

/**
 * Local breadcrumb with the same markup and classes as the framework `breadcrumb` component
 * (`<nav aria-label="breadcrumb"><ol class="breadcrumb text-sm align-items-center py-2">`).
 * Labels come from route `data: { breadcrumb: '...' }`, the same convention the framework reads.
 */
@Component({
  selector: 'breadcrumb',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './breadcrumb.component.html'
})
export class BreadcrumbComponent {
  private readonly router = inject(Router);

  readonly rootLabel = 'Home';
  readonly rootLink = '/source-data';
  readonly breadcrumbs = signal<Crumb[]>([]);

  constructor() {
    this.update();
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.update());
  }

  private update(): void {
    const crumbs: Crumb[] = [];
    // The router snapshot, not the ActivatedRoute tree: while a page is being created inside a nested
    // outlet (e.g. the Generate ETL side menu), some ActivatedRoute nodes have no snapshot yet.
    let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let url = '';
    while (route) {
      const child: ActivatedRouteSnapshot | undefined = route.children.find(c => c.outlet === 'primary');
      if (!child) {
        break;
      }
      const segment = child.url.map(s => s.path).join('/');
      if (segment) {
        url += `/${segment}`;
      }
      const label = child.data['breadcrumb'];
      // Empty-path children inherit the parent's data; skip them so the label is not repeated.
      if (label && segment) {
        crumbs.push({ label, url });
      }
      route = child;
    }
    this.breadcrumbs.set(crumbs);
  }
}
