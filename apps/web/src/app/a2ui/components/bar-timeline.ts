import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import type { TimePoint } from '@wrapanything/core';
import type { BarTimelineApi } from '../catalog';

@Component({
  selector: 'wa-bar-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    <div class="chart" role="img" [attr.aria-label]="summary()">
      @for (p of points(); track p.label; let i = $index) {
        <div class="col" [class.peak]="p.value === max()">
          <span class="v">{{ p.value || '' }}</span>
          <span class="bar" [style.height.%]="(p.value / max()) * 100" [style.animation-delay.ms]="i * 50"></span>
          <span class="l">{{ p.label }}</span>
        </div>
      }
    </div>
    @if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    .chart { display: flex; align-items: stretch; gap: 4px; height: 45cqb; margin: 1.5rem 0; }
    .col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; min-width: 0; }
    .bar {
      width: 100%; min-height: 3px; border-radius: 6px 6px 2px 2px;
      background: color-mix(in srgb, var(--fg) 35%, transparent);
      transform-origin: bottom; animation: grow 700ms both cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .peak .bar { background: var(--accent-2); }
    .v { font-size: 0.6rem; font-weight: 700; opacity: 0.8; }
    .l { font-size: 0.6rem; text-transform: uppercase; opacity: 0.7; }
    @keyframes grow { from { transform: scaleY(0); } }
  `,
})
export class BarTimeline extends CatalogComponent<typeof BarTimelineApi> {
  protected readonly points = computed(() => (this.props().points?.value() as TimePoint[] | undefined) ?? []);
  protected readonly max = computed(() => Math.max(1, ...this.points().map((p) => p.value)));
  protected readonly summary = computed(() => this.points().map((p) => `${p.label}: ${p.value}`).join(', '));
}
