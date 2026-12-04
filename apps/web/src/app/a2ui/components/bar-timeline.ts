import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { TimePoint } from '@wrapanything/core';
import { I18n } from '../../i18n';
import type { BarTimelineApi } from '../catalog';
import { DeckControl } from '../fx/deck-control';
import { formatNumber } from '../fx/media';

/** Bars that grow in a wave. Slide a finger across them to read each value; the peak wears a crown. */
@Component({
  selector: 'wa-bar-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    <p class="readout" aria-live="polite">
      <span class="big">{{ fmt(active().value) }}</span>
      <span>{{ props().unit?.value() }} · {{ active().label }}</span>
      @if (activeIndex() === peak()) { <span class="crown">👑 {{ t().yourPeak }}</span> }
    </p>
    <div class="chart" data-interactive role="img" [attr.aria-label]="summary()" (pointermove)="scrub($event)" (pointerdown)="scrub($event)">
      @for (p of points(); track $index; let i = $index) {
        <div class="col" [class.peak]="i === peak()" [class.active]="i === activeIndex()">
          <span class="bar" [style.height.%]="Math.max(2, (p.value / max()) * 100)" [style.animation-delay.ms]="i * 45"></span>
          <span class="l">{{ p.label }}</span>
        </div>
      }
    </div>
    @if (props().body?.value(); as body) { <p class="wa-body">{{ body }}</p> }
  `,
  styles: `
    .readout { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.5rem; margin: 0.4rem 0 0.8rem; font-weight: 800; min-height: 3.2rem; }
    .big { font: 800 2.6rem var(--font-display); color: var(--pop); line-height: 1; -webkit-text-stroke: 1.5px var(--fg); paint-order: stroke fill; }
    .crown { background: var(--fg); color: var(--bg); padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.75rem; animation: wa-pop-in 400ms var(--ease-spring); }
    .chart { display: flex; align-items: stretch; gap: 4px; height: 42cqb; margin-bottom: 1rem; touch-action: none; cursor: crosshair; }
    .col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; min-width: 0; }
    .bar {
      width: 100%; border-radius: 8px 8px 3px 3px; background: color-mix(in srgb, var(--fg) 30%, transparent);
      border: 2px solid transparent; transform-origin: bottom; animation: grow 800ms both var(--ease-spring);
      transition: background-color 150ms;
    }
    .peak .bar { background: var(--pop); border-color: var(--fg); }
    .active .bar { background: var(--fg); }
    .l { font-size: 0.6rem; font-weight: 800; text-transform: uppercase; opacity: 0.75; white-space: nowrap; overflow: hidden; max-width: 100%; }
    @keyframes grow { from { transform: scaleY(0); } }
  `,
})
export class BarTimeline extends CatalogComponent<typeof BarTimelineApi> {
  protected readonly Math = Math;
  protected readonly t = inject(I18n).t;
  private readonly locale = inject(I18n).locale;
  private readonly deck = inject(DeckControl, { optional: true });

  protected readonly points = computed(() => (this.props().points?.value() as TimePoint[] | undefined) ?? []);
  protected readonly max = computed(() => Math.max(1, ...this.points().map((p) => p.value)));
  protected readonly peak = computed(() => this.points().reduce((best, p, i, all) => (p.value > all[best].value ? i : best), 0));
  private readonly selected = signal<number | null>(null);
  protected readonly activeIndex = computed(() => this.selected() ?? this.peak());
  protected readonly active = computed(() => this.points()[this.activeIndex()] ?? { label: '', value: 0 });
  protected readonly summary = computed(() => this.points().map((p) => `${p.label}: ${p.value}`).join(', '));

  protected scrub(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const i = Math.min(this.points().length - 1, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * this.points().length)));
    if (i !== this.selected()) {
      this.selected.set(i);
      this.deck?.sfx('tick');
    }
  }

  protected fmt(n: number): string {
    return formatNumber(n, this.locale(), true);
  }
}
