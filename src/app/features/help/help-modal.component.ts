import { Component, inject, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbActiveModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { HELP_TITLE, HelpTopicId } from './help-content';
import { HelpPanelComponent } from './help-panel.component';

/** Help popup opened by the header help button (see `HelpService.open`). */
@Component({
  selector: 'app-help-modal',
  standalone: true,
  imports: [FaIconComponent, NgbTooltip, HelpPanelComponent],
  template: `
    <div class="yh-window">
      <div class="yh-header">
        <h1 id="yardi-help-title" class="yh-title">{{ title }}</h1>
        <div class="yh-header-actions">
          <button type="button" class="yh-header-btn" aria-label="Open help in a new window" ngbTooltip="Open in new window" (click)="popout(panel.popoutUrl())">
            <fa-icon [icon]="['far', 'arrow-up-right-from-square']"></fa-icon>
          </button>
          <button type="button" class="yh-header-btn" aria-label="Close help" (click)="activeModal.dismiss()">
            <fa-icon [icon]="['far', 'times']"></fa-icon>
          </button>
        </div>
      </div>
      <app-help-panel #panel class="yh-panel" [contextTopic]="contextTopic()"></app-help-panel>
    </div>
  `
})
export class HelpModalComponent {
  readonly activeModal = inject(NgbActiveModal);
  readonly contextTopic = signal<HelpTopicId>('getting-started');
  readonly title = HELP_TITLE;

  popout(url: string): void {
    window.open(url, '_blank');
    this.activeModal.close();
  }
}
