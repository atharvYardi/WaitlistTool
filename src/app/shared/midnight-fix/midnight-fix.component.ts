import { Component, inject, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { YardiControlModule } from 'yardi-angular-framework-bootstrap';

import { MidnightTimePolicy } from '../../models/midnight-time.model';
import { WaitlistStateService } from '../../services/waitlist-state.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { BannerComponent } from '../../common/components/banner/banner.component';

/**
 * Contextual prompt shown only after verification reports "midnight times".
 * Voyager rejects exactly-midnight date/times, so this offers the one-click fix
 * (and the choice of replacement time) at the moment the error is relevant.
 */
@Component({
  selector: 'app-midnight-fix',
  standalone: true,
  imports: [FormsModule, YardiControlModule, BannerComponent, FaIconComponent],
  templateUrl: './midnight-fix.component.html'
})
export class MidnightFixComponent {
  protected readonly state = inject(WaitlistStateService);

  protected readonly policyItems = this.state.midnightPolicy.policies.map(policy => ({
    id: policy,
    name: policy
  }));

  /** Emits after the fix and re-verification finished. */
  readonly fixed = output<void>();

  onPolicyChange(policy: MidnightTimePolicy): void {
    if (policy) this.state.setMidnightTimePolicy(policy);
  }

  async fix(): Promise<void> {
    await this.state.fixMidnightTimesAndReverify();
    this.fixed.emit();
  }
}
