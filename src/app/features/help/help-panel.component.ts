import { Component, ElementRef, computed, inject, input, signal, viewChild, OnInit } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { YardiToasterService } from 'yardi-angular-framework-bootstrap';
import { WaitlistStateService } from '../../services/waitlist-state.service';
import {
  HELP_ARTICLES,
  HELP_TITLE,
  HELP_TOPICS,
  HelpArticle,
  HelpTopicId,
  VALIDATION_RULES
} from './help-content';

type HelpView = 'home' | 'article' | 'search';
type HelpTab = 'help' | 'release';

/**
 * Body of the help window (toolbar, topic tree, article area, footer). Styled after the Yardi Help widget that
 * the CM header help button opens (`YardiHelpService.openYardiHelp`): Help / Release Updates tabs, search box,
 * collapsible topic tree, "Related Articles" home view, share and print actions.
 */
@Component({
  selector: 'app-help-panel',
  standalone: true,
  imports: [NgTemplateOutlet, FaIconComponent, NgbTooltip],
  templateUrl: './help-panel.component.html'
})
export class HelpPanelComponent implements OnInit {
  private readonly toaster = inject(YardiToasterService);
  readonly version = inject(WaitlistStateService).version;

  /** Topic of the page the help was opened from; drives "Related Articles". */
  readonly contextTopic = input<HelpTopicId>('getting-started');
  readonly initialArticleId = input<string | null>(null);

  readonly topics = HELP_TOPICS;
  readonly rules = VALIDATION_RULES;
  readonly year = new Date().getFullYear();

  readonly tab = signal<HelpTab>('help');
  readonly view = signal<HelpView>('home');
  readonly article = signal<HelpArticle | null>(null);
  readonly expanded = signal<ReadonlySet<HelpTopicId>>(new Set());
  readonly treeCollapsed = signal(false);
  readonly searchText = signal('');
  readonly searchQuery = signal('');
  readonly ruleQuery = signal('');

  private readonly contentRef = viewChild<ElementRef<HTMLElement>>('content');

  readonly relatedArticles = computed(() => {
    const topic = this.contextTopic();
    const own = HELP_ARTICLES.filter(a => a.topicId === topic);
    const extra = topic === 'getting-started'
      ? HELP_ARTICLES.filter(a => a.id === 'column-validation-rules')
      : HELP_ARTICLES.filter(a => a.id === 'how-to-use');
    return [...own, ...extra];
  });

  readonly searchResults = computed(() => {
    const words = this.searchQuery().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return [];
    }
    return HELP_ARTICLES.filter(a => {
      const text = `${a.title} ${a.keywords} ${this.topicTitle(a.topicId)}`.toLowerCase();
      return words.every(w => text.includes(w));
    });
  });

  readonly filteredRules = computed(() => {
    const q = this.ruleQuery().trim().toLowerCase();
    if (!q) {
      return this.rules;
    }
    return this.rules.filter(r => r.column.toLowerCase().includes(q) || r.validation.toLowerCase().includes(q));
  });

  ngOnInit(): void {
    const start = HELP_ARTICLES.find(a => a.id === this.initialArticleId());
    if (start) {
      this.openArticle(start);
    }
  }

  articlesOf(topicId: HelpTopicId): HelpArticle[] {
    return HELP_ARTICLES.filter(a => a.topicId === topicId);
  }

  topicTitle(topicId: HelpTopicId): string {
    return HELP_TOPICS.find(t => t.id === topicId)?.title ?? '';
  }

  isExpanded(topicId: HelpTopicId): boolean {
    return this.expanded().has(topicId);
  }

  toggleTopic(topicId: HelpTopicId): void {
    const next = new Set(this.expanded());
    if (next.has(topicId)) {
      next.delete(topicId);
    } else {
      next.add(topicId);
    }
    this.expanded.set(next);
  }

  goHome(): void {
    this.tab.set('help');
    this.view.set('home');
    this.article.set(null);
    this.scrollTop();
  }

  openArticle(article: HelpArticle): void {
    this.tab.set('help');
    this.article.set(article);
    this.view.set('article');
    if (!this.isExpanded(article.topicId)) {
      this.toggleTopic(article.topicId);
    }
    this.scrollTop();
  }

  onSearchInput(event: Event): void {
    this.searchText.set((event.target as HTMLInputElement).value);
  }

  runSearch(): void {
    const q = this.searchText().trim();
    if (!q) {
      this.goHome();
      return;
    }
    this.tab.set('help');
    this.searchQuery.set(q);
    this.view.set('search');
    this.article.set(null);
    this.scrollTop();
  }

  onRuleSearch(event: Event): void {
    this.ruleQuery.set((event.target as HTMLInputElement).value);
  }

  /** Link that opens this help, on the current article, in its own browser tab. */
  popoutUrl(): string {
    const target = this.article()?.id ?? this.contextTopic();
    return `${location.origin}${location.pathname}#/help/${target}`;
  }

  async share(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.popoutUrl());
      this.toaster.success('', 'Help link has been copied to the clipboard.');
    } catch {
      this.toaster.error('', 'Help link could not be copied.');
    }
  }

  print(): void {
    const content = this.contentRef()?.nativeElement.querySelector('.yh-printable');
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!content || !win) {
      return;
    }
    win.document.write(
      `<html><head><title>${HELP_TITLE}</title><style>body{font-family:Arial,sans-serif;font-size:13px;color:#333;padding:24px}` +
        `table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}</style></head>` +
        `<body>${content.innerHTML}</body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  }

  private scrollTop(): void {
    this.contentRef()?.nativeElement.scrollTo({ top: 0 });
  }
}
