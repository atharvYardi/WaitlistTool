import { Directive, ElementRef, HostListener, inject } from '@angular/core';

/** Stops the mouse wheel from incrementing/decrementing focused `input[type=number]` (browser default). */
@Directive({
  selector: 'input[type=number]',
  standalone: true
})
export class DisableNumberInputWheelDirective {
  private readonly el = inject(ElementRef<HTMLInputElement>);

  @HostListener('wheel', ['$event'])
  onWheel(event: WheelEvent): void {
    if (document.activeElement === this.el.nativeElement) {
      event.preventDefault();
    }
  }
}