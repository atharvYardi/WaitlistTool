import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs/operators';
import { HELP_ARTICLES, HELP_TITLE, HelpTopicId, isHelpTopicId } from './help-content';
import { HelpPanelComponent } from './help-panel.component';

/** Help in its own browser tab (the help window's "Open in new window" button). `:id` is a topic or an article. */
@Component({
  selector: 'app-help-page',
  standalone: true,
  imports: [HelpPanelComponent],
  template: `
    <div class="yh-window yh-window-page">
      <div class="yh-header">
        <h1 class="yh-title">{{ title }}</h1>
      </div>
      @let target = id();
      <app-help-panel class="yh-panel" [contextTopic]="contextTopic()" [initialArticleId]="target"></app-help-panel>
    </div>
  `
})
export class HelpPageComponent {
  readonly title = HELP_TITLE;
  readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id') ?? '')), { initialValue: '' });

  constructor() {
    document.title = HELP_TITLE;
  }

  readonly contextTopic = computed<HelpTopicId>(() => {
    const id = this.id();
    if (isHelpTopicId(id)) {
      return id;
    }
    return HELP_ARTICLES.find(a => a.id === id)?.topicId ?? 'getting-started';
  });
}
