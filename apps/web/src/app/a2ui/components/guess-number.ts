import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, type Signal } from '@angular/core';
import { I18n } from '../../i18n';
import type { GuessNumberApi } from '../catalog';
import { burst } from '../fx/confetti';
import { countUp } from '../fx/count-up';
import { DeckControl } from '../fx/deck-control';
import { formatNumber } from '../fx/media';

/** Quiz: three tilted options, one is the real number. Pick, then the truth counts up. */
@Component({
  selector: 'wa-guess-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <p class="wa-eyebrow">{{ props().label?.value() }}</p>
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    @if (picked() === null) {
      @if (props().body?.value(); as body) { <p class="wa-body">{{ body }}</p> }
      <div class="options" data-interactive>
        @for (option of options(); track $index) {
          <button type="button" class="option" [style.--i]="$index" (click)="pick($index)">{{ fmt(option) }}</button>
        }
      </div>
    } @else {
      <p class="verdict" [class.right]="right()">{{ verdict() }}</p>
      @if (!right()) { <p class="itwas">{{ t().itWas }}</p> }
      <p class="number" [style.font-size]="'min(9rem, ' + Math.floor(140 / Math.max(2, fmt(value()).length)) + 'cqi)'">{{ fmt(shown()?.() ?? 0) }}</p>
      @if (props().unit?.value(); as unit) { <p class="unit">{{ unit }}</p> }
      @if (!right()) {
        <p class="said">{{ t().youSaid }} <s>{{ fmt(options()[picked()!]) }}</s></p>
      }
    }
  `,
  styles: `
    .options { display: grid; gap: 0.8rem; width: 100%; margin-top: 1.4rem; }
    .option {
      cursor: pointer; border: 3px solid var(--fg); border-radius: 1.2rem; padding: 0.9rem;
      background: var(--bg); color: var(--fg); box-shadow: 5px 5px 0 var(--fg);
      font: 800 clamp(1.8rem, 11cqi, 2.6rem) var(--font-display); letter-spacing: -0.03em;
      transform: rotate(calc((var(--i) - 1) * 2deg));
      animation: wa-pop-in 500ms both var(--ease-spring); animation-delay: calc(var(--i) * 120ms + 200ms);
      transition: transform 150ms var(--ease-out);
    }
    .option:nth-child(2) { background: var(--pop); color: var(--bg); }
    .option:hover { transform: rotate(0) scale(1.04); }
    .verdict { margin: 0.5rem 0 0; font: 800 1.6rem var(--font-display); animation: wa-shake 500ms; }
    .verdict.right { animation: wa-pop-in 500ms var(--ease-spring); }
    .number {
      margin: 0.2rem 0 0; font-family: var(--font-display); font-weight: 800; font-stretch: 75%;
      font-size: clamp(4.5rem, 30cqi, 9rem); line-height: 0.85; letter-spacing: -0.05em; color: var(--pop);
      text-shadow: 4px 4px 0 var(--fg);
      font-variant-numeric: tabular-nums;
    }
    .unit { margin: 0.4rem 0 0; font-weight: 800; font-size: 1.2rem; }
    .itwas { margin: 0.6rem 0 0; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; font-size: 0.8rem; }
    .said { margin-top: 1rem; font-weight: 700; opacity: 0.85; }
  `,
})
export class GuessNumber extends CatalogComponent<typeof GuessNumberApi> {
  protected readonly Math = Math;
  protected readonly t = inject(I18n).t;
  private readonly locale = inject(I18n).locale;
  private readonly deck = inject(DeckControl, { optional: true });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly options = computed(() => (this.props().options?.value() as number[] | undefined) ?? []);
  protected readonly value = computed(() => Number(this.props().value?.value() ?? 0));
  protected readonly picked = signal<number | null>(null);
  protected readonly shown = signal<Signal<number> | null>(null);
  protected readonly right = computed(() => this.picked() !== null && this.options()[this.picked()!] === this.value());
  protected readonly verdict = computed(() => {
    const pool = this.right() ? this.t().guessRight : this.t().guessWrong;
    return pool[Math.round(this.value()) % pool.length];
  });

  protected pick(i: number): void {
    this.picked.set(i);
    this.shown.set(countUp(this.value()));
    const right = this.options()[i] === this.value();
    this.deck?.sfx(right ? 'correct' : 'wrong');
    if (right) burst(this.el.nativeElement.closest('.stage') ?? this.el.nativeElement, { count: 50 });
    this.deck?.done();
  }

  protected fmt(n: number): string {
    return formatNumber(Number.isInteger(this.value()) ? Math.round(n) : Math.round(n * 10) / 10, this.locale(), true);
  }
}
