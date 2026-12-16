import { NgClass, NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, TemplateRef } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbAlert } from '@ng-bootstrap/ng-bootstrap';
import { BannerMessage } from './bannerMessage.interface';

/** Copy of CM `common/components/banner` (selector `compliancemanager-banner`). */
@Component({
  selector: 'compliancemanager-banner',
  standalone: true,
  imports: [NgClass, NgTemplateOutlet, NgbAlert, FaIconComponent],
  templateUrl: './banner.component.html',
  styleUrl: './banner.component.scss'
})
export class BannerComponent implements OnChanges {
  @Input() messages: BannerMessage[] = [];
  @Input() type = 'info';
  @Input() messageTemplate?: TemplateRef<unknown>;
  @Input() showCloseIcon = false;
  @Input() classes = 'my-3';

  /** Local addition (not in CM): lets a parent clear the message it passed in when the banner is dismissed. */
  @Output() closed = new EventEmitter<void>();

  isClosed = false;

  /** A new message re-opens a banner that was dismissed earlier. */
  ngOnChanges(): void {
    this.isClosed = false;
  }

  onClose(): void {
    this.isClosed = true;
    this.closed.emit();
  }
}
