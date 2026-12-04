import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18n } from '../../i18n';
import type { BigNumberApi } from '../catalog';
import { countUp } from '../fx/count-up';
import { formatNumber } from '../fx/media';

/** A single stat, huge, counting up, with an echo behind it. Never written by the model. */
@Component({
  selector: 'wa-big-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <p class="wa-eyebrow">{{ props().label?.value() }}</p>
    <div class="stack" [attr.aria-label]="final()" [style.font-size]="size()">
      <span class="echo e2" aria-hidden="true">{{ final() }}</span>
      <span class="echo e1" aria-hidden="true">{{ final() }}</span>
      <span class="number">{{ live() }}</span>
    </div>
    @if (props().unit?.value(); as unit) { <p class="unit">{{ unit }}</p> }
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    @if (props().body?.value(); as body) { <p class="wa-body">{{ body }}</p> }
  `,
  styles: `
    .stack { position: relative; display: grid; margin: 0.5rem 0; }
    .stack > * { grid-area: 1 / 1; font-family: var(--font-display); font-weight: 800; font-stretch: 75%; line-height: 0.85; letter-spacing: -0.05em; font-size: inherit; font-variant-numeric: tabular-nums; }
    .number { color: var(--pop); -webkit-text-stroke: 3px var(--fg); paint-order: stroke fill; animation: wa-pop-in 600ms var(--ease-spring); }
    .echo { color: transparent; -webkit-text-stroke: 2px var(--fg); opacity: 0.35; }
    .e1 { transform: translate(8px, 8px); animation: echo 2.4s ease-in-out infinite; }
    .e2 { transform: translate(16px, 16px); opacity: 0.18; animation: echo 2.4s 200ms ease-in-out infinite; }
    .unit { margin: 0 0 1.2rem; font-weight: 800; font-size: 1.3rem; text-transform: uppercase; letter-spacing: 0.06em; }
    @keyframes echo { 50% { transform: translate(4px, 4px); } }
  `,
})
export class BigNumber extends CatalogComponent<typeof BigNumberApi> {
  private readonly locale = inject(I18n).locale;
  private readonly target = computed(() => Number(this.props().value?.value() ?? 0));
  private readonly counter = computed(() => countUp(this.target()));
  protected readonly live = computed(() => this.format(this.counter()()));
  protected readonly final = computed(() => this.format(this.target()));
  /** Fits the final number on one line whatever its length. */
  protected readonly size = computed(() => `min(11rem, ${Math.floor(150 / Math.max(2, this.final().length))}cqi)`);

  private format(n: number): string {
    return formatNumber(Number.isInteger(this.target()) ? Math.round(n) : Math.round(n * 10) / 10, this.locale(), true);
  }
}
