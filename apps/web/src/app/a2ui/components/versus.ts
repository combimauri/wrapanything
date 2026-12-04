import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, type Signal } from '@angular/core';
import { I18n } from '../../i18n';
import type { VersusApi } from '../catalog';
import { burst } from '../fx/confetti';
import { countUp } from '../fx/count-up';
import { DeckControl } from '../fx/deck-control';
import { formatNumber } from '../fx/media';

/** Two stats face off. Tap the side you think won; the bar settles the score. */
@Component({
  selector: 'wa-versus',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    <div class="arena" data-interactive [class.done]="picked() !== null">
      @for (side of sides(); track side.key; let i = $index) {
        <button type="button" class="side" [class.win]="picked() !== null && winner() === i" [class.mine]="picked() === i" [style.flex-grow]="grow(i)" (click)="pick(i)">
          <span class="label">{{ side.label }}</span>
          @if (picked() !== null) {
            <span class="num">{{ fmt(counters()[i]()) }}</span>
            @if (side.unit) { <span class="unit">{{ side.unit }}</span> }
            @if (winner() === i) { <span class="badge">👑 {{ t().winner }}</span> }
          }
        </button>
        @if (i === 0) { <span class="vs" aria-hidden="true">VS</span> }
      }
    </div>
    @if (picked() === null) {
      <p class="wa-hint">👆 {{ t().chooseSide }}</p>
    } @else if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    .arena { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 0.6rem; margin: 0.6rem 0; }
    .side {
      flex: 1 1 0; min-height: 5rem; cursor: pointer; border: 3px solid var(--fg); border-radius: 1.3rem; padding: 0.8rem;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.2rem; text-align: center;
      background: var(--bg); color: var(--fg); box-shadow: 5px 5px 0 var(--fg);
      transition: flex-grow 900ms var(--ease-spring), transform 200ms var(--ease-out), background-color 300ms;
    }
    .side:last-of-type { background: var(--pop); color: var(--bg); }
    .side:hover { transform: scale(1.02); }
    .done .side { cursor: default; }
    .side.win { box-shadow: 0 0 0 5px var(--fg), 8px 8px 0 var(--fg); }
    .label { font-weight: 800; font-size: 1rem; text-wrap: balance; }
    .num { font: 800 clamp(2.4rem, 15cqi, 4rem) var(--font-display); line-height: 0.9; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
    .unit { font-size: 0.8rem; font-weight: 700; }
    .badge { margin-top: 0.3rem; padding: 0.2rem 0.6rem; border-radius: 999px; background: var(--fg); color: var(--bg); font-size: 0.75rem; font-weight: 800; animation: wa-pop-in 500ms var(--ease-spring); }
    .side:last-of-type .badge { background: var(--bg); color: var(--fg); }
    .vs {
      position: absolute; left: 50%; top: 50%; translate: -50% -50%; z-index: 2; width: 3.4rem; height: 3.4rem; border-radius: 50%;
      display: grid; place-items: center; background: var(--fg); color: var(--bg); font: 800 1.3rem var(--font-display);
      rotate: -8deg; animation: wa-pulse 1.2s ease-in-out infinite;
    }
    .done .vs { animation: none; }
  `,
})
export class Versus extends CatalogComponent<typeof VersusApi> {
  protected readonly t = inject(I18n).t;
  private readonly locale = inject(I18n).locale;
  private readonly deck = inject(DeckControl, { optional: true });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly sides = computed(() => [
    { key: 'l', label: this.props().leftlabel?.value() ?? '', value: Number(this.props().leftvalue?.value() ?? 0), unit: this.props().leftunit?.value() },
    { key: 'r', label: this.props().rightlabel?.value() ?? '', value: Number(this.props().rightvalue?.value() ?? 0), unit: this.props().rightunit?.value() },
  ]);
  protected readonly winner = computed(() => {
    const [a, b] = this.sides();
    return a.value === b.value ? -1 : a.value > b.value ? 0 : 1;
  });
  protected readonly picked = signal<number | null>(null);
  protected readonly counters = signal<Signal<number>[]>([]);

  protected grow(i: number): number {
    if (this.picked() === null) return 1;
    const [a, b] = this.sides();
    const total = a.value + b.value || 1;
    return 0.35 + ((i === 0 ? a.value : b.value) / total) * 2;
  }

  protected pick(i: number): void {
    if (this.picked() !== null) return;
    this.picked.set(i);
    this.counters.set(this.sides().map((s) => countUp(s.value, 1100)));
    const right = this.winner() === i || this.winner() === -1;
    this.deck?.sfx(right ? 'correct' : 'wrong');
    if (right) burst(this.el.nativeElement.closest('.stage') ?? this.el.nativeElement, { count: 40 });
    this.deck?.done();
  }

  protected fmt(n: number): string {
    return formatNumber(Math.round(n * 10) / 10, this.locale(), true);
  }
}
