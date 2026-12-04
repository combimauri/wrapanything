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
    <blockquote>
      @for (w of words(); track $index) {
        <span class="w" [class.wa-mark]="w.hot" [style.animation-delay.ms]="200 + $index * 70">{{ w.text }}</span>{{ ' ' }}
      }
    </blockquote>
    @if (props().source?.value(); as source) { <p class="source">— {{ source }}</p> }
    @if (props().body?.value(); as body) { <p class="wa-body">{{ body }}</p> }
  `,
  styles: `
    .mark { font: 800 9rem/0.6 var(--font-display); color: var(--pop); margin-top: 1rem; -webkit-text-stroke: 3px var(--fg); paint-order: stroke fill; }
    blockquote { margin: 0.5rem 0 1rem; font: 800 clamp(1.5rem, 8.5cqi, 2.3rem)/1.08 var(--font-display); font-stretch: 85%; letter-spacing: -0.02em; text-wrap: balance; }
    .w { display: inline-block; animation: wa-rise 500ms both var(--ease-spring); }
    .source { margin: 0 0 0.8rem; font-weight: 800; opacity: 0.85; }
  `,
})
export class PullQuote extends CatalogComponent<typeof PullQuoteApi> {
  protected readonly words = computed(() => {
    const words = (this.props().text?.value() ?? '').split(/\s+/).filter(Boolean);
    const hot = new Set([...words].sort((a, b) => b.length - a.length).slice(0, 2));
    return words.map((text: string) => ({ text, hot: hot.has(text) && text.length > 6 }));
  });
}
