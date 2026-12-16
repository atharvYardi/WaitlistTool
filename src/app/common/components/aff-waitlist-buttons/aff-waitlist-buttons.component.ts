import { NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, Output, TemplateRef } from '@angular/core';

/**
 * Sticky footer button bar. Contract and markup are modeled on CM `pha-vendor-buttons`
 * (Back on the left, secondary and primary buttons on the right, one primary per bar).
 */
@Component({
  selector: 'compliancemanager-aff-waitlist-buttons',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './aff-waitlist-buttons.component.html'
})
export class AffWaitlistButtonsComponent {
  @Input() backLabel = 'Back';
  @Input() nextLabel = 'Next';
  @Input() showBack = false;
  @Input() showNext = false;
  @Input() disabled = false;
  @Input() buttonsTemplate?: TemplateRef<unknown>;

  @Output() backOutput = new EventEmitter<void>();
  @Output() nextOutput = new EventEmitter<void>();
}
