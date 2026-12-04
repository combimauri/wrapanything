import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { TimePoint } from '@wrapanything/core';
import { I18n } from '../../i18n';
import type { HeatmapApi } from '../catalog';
import { DeckControl } from '../fx/deck-control';

interface Cell {
  date: string;
  value: number;
  level: number;
  /** Column (weekday, Monday = 0) inside the month. */
  col: number;
  row: number;
  order: number;
}

/**
 * The year as twelve little calendars (reads well in portrait, unlike a 53-column strip).
 * Days light up in a wave; tap any day to see its number.
 */
@Component({
  selector: 'wa-heatmap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    <div class="chips">
      <span class="chip-s"><b>{{ activeDays() }}</b> {{ t().activeDays }}</span>
      @if (best(); as b) { <span class="chip-s"><b>{{ b.value }}</b> {{ t().bestDay }}: {{ day(b.date) }}</span> }
    </div>
    <div class="months" data-interactive>
      @for (m of months(); track m.label) {
        <div class="month">
          <span class="ml">{{ m.label }}</span>
          <div class="grid">
            @for (c of m.cells; track c.date) {
              <button
                type="button"
                class="cell"
                [attr.data-level]="c.level"
                [class.sel]="selected()?.date === c.date"
                [style.grid-column]="c.col + 1"
                [style.grid-row]="c.row + 1"
                [style.animation-delay.ms]="c.order * 3"
                [attr.aria-label]="c.date + ': ' + c.value"
                (click)="select(c)"
              ></button>
            }
          </div>
        </div>
      }
    </div>
    <p class="detail" aria-live="polite">
      @if (selected(); as s) { <b>{{ day(s.date) }}</b> · {{ s.value }} {{ props().unit?.value() }} } @else { 👆 {{ t().tapDay }} }
    </p>
    @if (props().body?.value(); as body) { <p class="wa-body">{{ body }}</p> }
  `,
  styles: `
    .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.7rem; }
    .chip-s { padding: 0.25rem 0.6rem; border-radius: 999px; border: 2px solid var(--fg); font-size: 0.75rem; font-weight: 700; }
    .chip-s b { font-size: 0.95rem; }
    .months { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem 0.45rem; }
    .ml { display: block; font-size: 0.6rem; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; opacity: 0.8; }
    .grid { display: grid; grid-template-columns: repeat(7, 1fr); grid-template-rows: repeat(6, auto); gap: 1.5px; }
    .cell { aspect-ratio: 1; border: 0; padding: 0; border-radius: 2px; cursor: pointer; background: color-mix(in srgb, var(--fg) 14%, transparent); animation: light 400ms both var(--ease-out); }
    .cell[data-level='1'] { background: color-mix(in srgb, var(--pop) 40%, transparent); }
    .cell[data-level='2'] { background: color-mix(in srgb, var(--pop) 70%, transparent); }
    .cell[data-level='3'] { background: var(--pop); }
    .cell[data-level='4'] { background: var(--fg); }
    .cell.sel { outline: 2px solid var(--fg); outline-offset: 1px; transform: scale(1.5); position: relative; z-index: 1; }
    .detail { margin: 0.7rem 0 0.4rem; font-weight: 700; min-height: 1.4em; }
    @keyframes light { from { opacity: 0; transform: scale(0); } }
  `,
})
export class Heatmap extends CatalogComponent<typeof HeatmapApi> {
  protected readonly t = inject(I18n).t;
  private readonly locale = inject(I18n).locale;
  private readonly deck = inject(DeckControl, { optional: true });
  protected readonly selected = signal<Cell | null>(null);

  private readonly points = computed(() => (this.props().points?.value() as TimePoint[] | undefined) ?? []);
  protected readonly activeDays = computed(() => this.points().filter((p) => p.value > 0).length);
  protected readonly best = computed(() => {
    const top = this.points().reduce<TimePoint | null>((a, p) => (!a || p.value > a.value ? p : a), null);
    return top && top.value > 0 ? { date: top.label, value: top.value } : null;
  });

  protected readonly months = computed(() => {
    const points = this.points();
    const nonZero = points.map((p) => p.value).filter((v) => v > 0).sort((a, b) => a - b);
    const q = (f: number) => nonZero[Math.floor(f * (nonZero.length - 1))] ?? 1;
    const cuts = [q(0.25), q(0.5), q(0.8)];
    const fmt = new Intl.DateTimeFormat(this.locale(), { month: 'short', timeZone: 'UTC' });
    const byMonth = new Map<number, Cell[]>();
    points.forEach((p, order) => {
      const d = new Date(`${p.label}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) return;
      const m = d.getUTCMonth();
      const firstWeekday = (new Date(Date.UTC(d.getUTCFullYear(), m, 1)).getUTCDay() + 6) % 7;
      const col = (d.getUTCDay() + 6) % 7;
      const row = Math.floor((d.getUTCDate() - 1 + firstWeekday) / 7);
      const level = p.value <= 0 ? 0 : p.value <= cuts[0] ? 1 : p.value <= cuts[1] ? 2 : p.value <= cuts[2] ? 3 : 4;
      const list = byMonth.get(m) ?? [];
      list.push({ date: p.label, value: p.value, level, col, row, order });
      byMonth.set(m, list);
    });
    return [...byMonth.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([m, cells]) => ({ label: fmt.format(new Date(Date.UTC(2020, m, 1))).replace('.', ''), cells }));
  });

  protected select(cell: Cell): void {
    this.selected.set(cell);
    this.deck?.sfx(cell.value > 0 ? 'pop' : 'tick');
  }

  protected day(date: string): string {
    return new Intl.DateTimeFormat(this.locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  }
}
