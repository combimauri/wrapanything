import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import type { PullQuoteApi } from '../catalog';

/** A sentence from the source, typeset big and revealed word by word, longest words highlighted. */
@Component({
  selector: 'wa-pull-quote',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <p class="wa-eyebrow">{{ props().title?.value() }}</p>
    <span class="mark" aria-hidden="true">“</span>
    <blockquote [style.font-size]="size()">
      @for (w of words(); track $index) {
        <span class="w" [class.wa-mark]="w.hot" [style.animation-delay.ms]="200 + $index * 70">{{ w.text }}</span>{{ ' ' }}
      }
    </blockquote>
    @if (props().source?.value(); as source) { <p class="source">— {{ source }}</p> }
    @if (body(); as body) { <p class="wa-body">{{ body }}</p> }
  `,
  styles: `
    .mark { font: 800 9rem/0.6 var(--font-display); color: var(--pop); margin-top: 1rem; -webkit-text-stroke: 3px var(--fg); paint-order: stroke fill; }
    blockquote { margin: 0.5rem 0 1rem; font: 800 clamp(1.5rem, 8.5cqi, 2.3rem)/1.08 var(--font-display); font-stretch: 85%; letter-spacing: -0.02em; text-wrap: balance; }
    .w { display: inline-block; animation: wa-rise 500ms both var(--ease-spring); }
    .source { margin: 0 0 0.8rem; font-weight: 800; opacity: 0.85; }
  `,
})
export class PullQuote extends CatalogComponent<typeof PullQuoteApi> {
  private readonly text = computed(() => this.props().text?.value() ?? '');
  /** Long quotes get smaller type so they always fit the story. */
  protected readonly size = computed(() => {
    const n = this.text().length;
    return `min(2.3rem, ${n > 130 ? 6 : n > 90 ? 7 : 8.5}cqi)`;
  });
  /** Models sometimes paste the quote again as body copy; don't show it twice. */
  protected readonly body = computed(() => {
    const body = this.props().body?.value() ?? '';
    const head = this.text().slice(0, 30).toLowerCase();
    return head && body.toLowerCase().includes(head) ? '' : body;
  });

  protected readonly words = computed(() => {
    const words = this.text().split(/\s+/).filter(Boolean);
    const hot = new Set([...words].sort((a, b) => b.length - a.length).slice(0, 2));
    return words.map((text: string) => ({ text, hot: hot.has(text) && text.length > 6 }));
  });
}
