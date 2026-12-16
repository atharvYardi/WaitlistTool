import { Injectable, inject } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { HelpModalComponent } from '../features/help/help-modal.component';
import { HelpTopicId } from '../features/help/help-content';

@Injectable({ providedIn: 'root' })
export class HelpService {
  private readonly modal = inject(NgbModal);

  open(contextTopic: HelpTopicId): void {
    const ref = this.modal.open(HelpModalComponent, {
      modalDialogClass: 'yardi-help-dialog',
      windowClass: 'yardi-help-modal',
      ariaLabelledBy: 'yardi-help-title'
    });
    (ref.componentInstance as HelpModalComponent).contextTopic.set(contextTopic);
  }
}
