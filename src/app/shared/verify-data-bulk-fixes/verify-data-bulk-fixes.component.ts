import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { YardiControlModule } from 'yardi-angular-framework-bootstrap';
import { BannerComponent } from '../../common/components/banner/banner.component';
import { WaitlistStateService } from '../../services/waitlist-state.service';
import { WAITLIST_COMMENT_MAX_LENGTH } from '../../utils/string-utils';

/**
 * Bulk fixes on Verify Data for missing numeric fields and over-length comments.
 * Midnight times stay in {@link MidnightFixComponent}.
 */
@Component({
  selector: 'app-verify-data-bulk-fixes',
  standalone: true,
  imports: [FormsModule, YardiControlModule, BannerComponent, FaIconComponent],
  templateUrl: './verify-data-bulk-fixes.component.html'
})
export class VerifyDataBulkFixesComponent {
  protected readonly state = inject(WaitlistStateService);
  protected readonly commentMaxLength = WAITLIST_COMMENT_MAX_LENGTH;

  readonly bedroomSize = signal('1');
  readonly bedroomItems = Array.from({ length: 10 }, (_, n) => ({
    id: String(n),
    name: String(n)
  }));

  readonly fixed = output<void>();

  async fixHouseholdSize(): Promise<void> {
    await this.state.fixMissingHouseholdSizesAndReverify();
    this.fixed.emit();
  }

  async fixBedroomSize(): Promise<void> {
    await this.state.fixMissingBedroomSize1AndReverify(this.bedroomSize());
    this.fixed.emit();
  }

  async fixComments(): Promise<void> {
    await this.state.fixLongCommentsAndReverify();
    this.fixed.emit();
  }
}