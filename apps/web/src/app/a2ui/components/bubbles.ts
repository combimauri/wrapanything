import { CatalogComponent } from '@a2ui/angular';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { RankingItem } from '@wrapanything/core';
import { I18n } from '../../i18n';
import type { BubblesApi } from '../catalog';
import { burst } from '../fx/confetti';
import { DeckControl } from '../fx/deck-control';
import { formatNumber } from '../fx/media';

interface Bubble {
  item: RankingItem;
  r: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  popped: boolean;
}

/** A ranking as floating bubbles sized by value. Drag them around; tap to pop and see the number. */
@Component({
  selector: 'wa-bubbles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    <div class="field" #field data-interactive>
      @for (b of bubbles(); track $index; let i = $index) {
        @if (!b.popped) {
          <button
            type="button"
            class="bubble"
            [style.--tone]="i % 5"
            [style.width.px]="b.r * 2"
            [style.height.px]="b.r * 2"
            [style.transform]="'translate(' + (b.x - b.r) + 'px,' + (b.y - b.r) + 'px)'"
            [style.font-size.px]="Math.max(11, b.r / 3.2)"
            (pointerdown)="grab($event, i)"
            [attr.aria-label]="b.item.label"
          >
            {{ b.item.label }}
          </button>
        }
      }
      @if (toast(); as t) {
        <p class="toast" [style.left.px]="t.x" [style.top.px]="t.y">
          <strong>{{ t.label }}</strong>
          @if (t.value) { <span>{{ t.value }}</span> }
        </p>
      }
    </div>
    <p class="wa-hint">🫧 {{ poppedCount() }}/{{ bubbles().length }} {{ t().popped }}</p>
  `,
  styles: `
    .field { position: relative; flex: 1; min-height: 0; margin: 0.5rem -0.6rem 0; touch-action: none; }
    .bubble {
      position: absolute; left: 0; top: 0; border-radius: 50%; border: 3px solid var(--fg); cursor: grab;
      display: grid; place-items: center; padding: 0.3rem; text-align: center; line-height: 1;
      font-family: var(--font-display); font-weight: 800; overflow: hidden; word-break: break-word;
      background: radial-gradient(circle at 30% 28%, color-mix(in srgb, white 55%, transparent) 0 12%, transparent 13%), var(--pop);
      color: var(--bg); box-shadow: inset -6px -8px 0 color-mix(in srgb, black 15%, transparent);
      animation: wa-pop-in 500ms both var(--ease-spring);
    }
    .bubble:nth-child(even) { background: radial-gradient(circle at 30% 28%, color-mix(in srgb, white 55%, transparent) 0 12%, transparent 13%), var(--fg); color: var(--bg); }
    .bubble:active { cursor: grabbing; }
    .toast {
      position: absolute; translate: -50% -120%; margin: 0; padding: 0.4rem 0.8rem; border-radius: 0.8rem; z-index: 3;
      background: var(--fg); color: var(--bg); display: grid; text-align: center; white-space: nowrap; pointer-events: none;
      animation: wa-pop-in 300ms var(--ease-spring);
    }
    .toast span { font-weight: 700; font-size: 0.85rem; }
    .wa-hint { align-self: center; }
  `,
})
export class Bubbles extends CatalogComponent<typeof BubblesApi> {
  protected readonly Math = Math;
  protected readonly t = inject(I18n).t;
  private readonly locale = inject(I18n).locale;
  private readonly deck = inject(DeckControl, { optional: true });
  private readonly field = viewChild.required<ElementRef<HTMLElement>>('field');

  private readonly items = computed(() => ((this.props().items?.value() as RankingItem[] | undefined) ?? []).slice(0, 8));
  protected readonly bubbles = signal<Bubble[]>([]);
  protected readonly toast = signal<{ x: number; y: number; label: string; value: string } | null>(null);
  protected readonly poppedCount = computed(() => this.bubbles().filter((b) => b.popped).length);
  private dragging: { i: number; dx: number; dy: number; moved: number; sx: number; sy: number } | null = null;
  private frame = 0;
  private finished = false;

  constructor() {
    super();
    afterNextRender(() => {
      const el = this.field().nativeElement;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const max = Math.max(1, ...this.items().map((it) => it.value ?? 1));
      const base = Math.min(w, h) / 6.2;
      this.bubbles.set(
        this.items().map((item, i) => {
          const r = base * (0.6 + 0.9 * Math.sqrt((item.value ?? max / 2) / max));
          return { item, r, x: w / 2 + Math.cos(i * 2.4) * w * 0.25, y: h / 2 + Math.sin(i * 2.4) * h * 0.25, vx: 0, vy: 0, popped: false };
        }),
      );
      const step = () => {
        this.simulate(el.clientWidth, el.clientHeight);
        this.frame = requestAnimationFrame(step);
      };
      this.frame = requestAnimationFrame(step);
      el.addEventListener('pointermove', (e) => this.move(e));
      el.addEventListener('pointerup', (e) => this.drop(e));
      el.addEventListener('pointercancel', () => (this.dragging = null));
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private simulate(w: number, h: number): void {
    const list = this.bubbles().map((b) => ({ ...b }));
    const t = performance.now() / 1000;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.popped || this.dragging?.i === i) continue;
      b.vx += (w / 2 - b.x) * 0.0009 + Math.sin(t + i) * 0.03;
      b.vy += (h / 2 - b.y) * 0.0009 + Math.cos(t * 0.8 + i) * 0.03;
      for (let j = 0; j < list.length; j++) {
        const o = list[j];
        if (i === j || o.popped) continue;
        const dx = b.x - o.x;
        const dy = b.y - o.y;
        const dist = Math.hypot(dx, dy) || 1;
        const overlap = b.r + o.r + 4 - dist;
        if (overlap > 0) {
          b.vx += (dx / dist) * overlap * 0.05;
          b.vy += (dy / dist) * overlap * 0.05;
        }
      }
      b.vx *= 0.9;
      b.vy *= 0.9;
      b.x = Math.min(w - b.r, Math.max(b.r, b.x + b.vx));
      b.y = Math.min(h - b.r, Math.max(b.r, b.y + b.vy));
    }
    this.bubbles.set(list);
  }

  protected grab(event: PointerEvent, i: number): void {
    const b = this.bubbles()[i];
    const rect = this.field().nativeElement.getBoundingClientRect();
    this.field().nativeElement.setPointerCapture(event.pointerId);
    this.dragging = { i, dx: event.clientX - rect.left - b.x, dy: event.clientY - rect.top - b.y, moved: 0, sx: event.clientX, sy: event.clientY };
  }

  private move(event: PointerEvent): void {
    const d = this.dragging;
    if (!d) return;
    const rect = this.field().nativeElement.getBoundingClientRect();
    d.moved = Math.max(d.moved, Math.hypot(event.clientX - d.sx, event.clientY - d.sy));
    this.bubbles.update((list) => list.map((b, i) => (i === d.i ? { ...b, x: event.clientX - rect.left - d.dx, y: event.clientY - rect.top - d.dy } : b)));
  }

  private drop(event: PointerEvent): void {
    const d = this.dragging;
    this.dragging = null;
    if (!d || d.moved > 8) return;
    this.pop(d.i, event);
  }

  private pop(i: number, event: PointerEvent): void {
    const b = this.bubbles()[i];
    const rect = this.field().nativeElement.getBoundingClientRect();
    this.bubbles.update((list) => list.map((x, j) => (j === i ? { ...x, popped: true } : x)));
    this.deck?.sfx('pop');
    const unit = this.props().unit?.value() ?? '';
    this.toast.set({
      x: b.x,
      y: b.y,
      label: b.item.label,
      value: b.item.value !== undefined ? `${formatNumber(b.item.value, this.locale(), true)} ${unit}`.trim() : '',
    });
    burst(this.field().nativeElement, { x: event.clientX - rect.left, y: event.clientY - rect.top, count: 14, spread: Math.PI * 2 });
    if (!this.finished && (this.poppedCount() >= Math.min(3, this.bubbles().length))) {
      this.finished = true;
      this.deck?.done();
    }
  }
}
