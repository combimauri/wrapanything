import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed, effect, LOCALE_ID, inject, signal } from '@angular/core';
import type { BigNumberApi } from '../catalog';

/** A single stat that counts up from zero. The number is bound to the data model, never written by the model. */
@Component({
  selector: 'wa-big-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <p class="wa-eyebrow">{{ props().label?.value() }}</p>
    <p class="number" [attr.aria-label]="formatted(target())">{{ formatted(shown()) }}</p>
    @if (props().unit?.value(); as unit) {
      <p class="unit">{{ unit }}</p>
    }
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    @if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    .number {
      margin: 0;
      font-family: var(--font-display);
      font-size: clamp(4rem, 22cqi, 8.5rem);
      font-weight: 800;
      line-height: 0.9;
      letter-spacing: -0.04em;
      font-variant-numeric: tabular-nums;
      color: var(--accent-2);
    }
    .unit { margin: 0.25rem 0 1.25rem; font-weight: 700; font-size: 1.1rem; }
  `,
})
export class BigNumber extends CatalogComponent<typeof BigNumberApi> {
  private readonly fmt = new Intl.NumberFormat(inject(LOCALE_ID));
  protected readonly target = computed(() => Number(this.props().value?.value() ?? 0));
  protected readonly shown = signal(0);

  constructor() {
    super();
    effect((onCleanup) => {
      const target = this.target();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return this.shown.set(target);
      const start = performance.now();
      let frame = requestAnimationFrame(function tick(this: BigNumber, now: number) {
        const t = Math.min((now - start) / 1200, 1);
        this.shown.set(target * (1 - Math.pow(1 - t, 3)));
        if (t < 1) frame = requestAnimationFrame(tick.bind(this));
      }.bind(this));
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  protected formatted(n: number): string {
    return Number.isInteger(this.target()) ? this.fmt.format(Math.round(n)) : this.fmt.format(Math.round(n * 10) / 10);
  }
}
