import { AfterViewInit, Directive, ElementRef, HostListener, Input, NgZone, OnDestroy, inject } from '@angular/core';

/**
 * Caps a scroll container so the page card (with its sticky footer bar) fits in the viewport.
 * The height is measured, not hard-coded, because banners and hints above the grid come and go.
 */
@Directive({
  selector: '[appFitViewportHeight]',
  standalone: true
})
export class FitViewportHeightDirective implements AfterViewInit, OnDestroy {
  /** Smallest height before the page itself scrolls instead (small screens). */
  @Input() minFitHeight = 240;

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly zone = inject(NgZone);
  private observer?: ResizeObserver;
  private frame = 0;

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.observer = new ResizeObserver(() => this.schedule());
      const el = this.host.nativeElement;
      this.observer.observe(el);
      const card = this.pageCard(el);
      if (card) {
        this.observer.observe(card);
      }
    });
    this.schedule();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    cancelAnimationFrame(this.frame);
  }

  @HostListener('window:resize')
  schedule(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.fit());
  }

  /** The page card is the closest card with the footer bar; the grid may sit in a nested card without one. */
  private pageCard(el: HTMLElement): HTMLElement | null {
    let card = el.closest('.card') as HTMLElement | null;
    while (card && !card.querySelector('.card-footer-no-flex')) {
      card = card.parentElement?.closest('.card') as HTMLElement | null;
    }
    return card ?? (el.closest('.card') as HTMLElement | null);
  }

  private fit(): void {
    const el = this.host.nativeElement;
    if (!el.offsetParent) {
      return;
    }
    const card = this.pageCard(el);

    const top = el.getBoundingClientRect().top + window.scrollY;
    const below = card ? card.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom : 0;
    const cardMargin = card ? parseFloat(getComputedStyle(card).marginBottom) || 0 : 0;
    const bottomGap = 12;
    const appFooter = document.querySelector<HTMLElement>('.credit-footer')?.offsetHeight ?? 0;
    const reserved = below + cardMargin + bottomGap + appFooter;

    const height = Math.max(this.minFitHeight, Math.floor(window.innerHeight - top - reserved));
    if (el.style.maxHeight !== `${height}px`) {
      el.style.maxHeight = `${height}px`;
    }
  }
}
