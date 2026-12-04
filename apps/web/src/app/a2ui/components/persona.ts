import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { I18n } from '../../i18n';
import type { PersonaApi } from '../catalog';
import { burst } from '../fx/confetti';
import { DeckControl } from '../fx/deck-control';

/** The persona of the year as a scratch card. Scratch (or press Reveal) to uncover it. */
@Component({
  selector: 'wa-persona',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <p class="wa-eyebrow">{{ t().personaEyebrow }}</p>
    <div class="ticket" #ticket data-interactive>
      <div class="prize">
        <span class="emoji">{{ props().emoji?.value() }}</span>
        <h2 class="wa-display">{{ props().title?.value() }}</h2>
      </div>
      @if (!revealed()) {
        <canvas #canvas (pointerdown)="start($event)" (pointermove)="scratch($event)" (pointerup)="end()" (pointercancel)="end()"></canvas>
      }
    </div>
    @if (revealed()) {
      @if (props().body?.value(); as body) { <p class="wa-body reveal-body">{{ body }}</p> }
    } @else {
      <button type="button" class="reveal" (click)="reveal()">🪙 {{ t().reveal }}</button>
    }
  `,
  styles: `
    .ticket {
      position: relative; width: 100%; border-radius: 1.4rem; border: 4px dashed var(--fg); padding: 1.6rem 1rem; margin: 0.4rem 0 1rem;
      background: var(--bg); overflow: hidden; touch-action: none;
    }
    .prize { display: grid; justify-items: center; gap: 0.4rem; }
    .emoji { font-size: 5rem; line-height: 1; }
    .prize .wa-display { margin: 0; color: var(--pop); -webkit-text-stroke: 2px var(--fg); paint-order: stroke fill; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; transition: opacity 400ms; }
    .reveal { cursor: pointer; border: 3px solid var(--fg); border-radius: 999px; padding: 0.5rem 1.1rem; background: var(--fg); color: var(--bg); font-weight: 800; }
    .reveal-body { animation: wa-rise 500ms var(--ease-spring); }
    :host-context(.revealed) .emoji { animation: wa-pop-in 700ms var(--ease-spring); }
  `,
})
export class Persona extends CatalogComponent<typeof PersonaApi> {
  protected readonly t = inject(I18n).t;
  private readonly deck = inject(DeckControl, { optional: true });
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly ticket = viewChild.required<ElementRef<HTMLElement>>('ticket');
  protected readonly revealed = signal(false);
  private drawing = false;
  private strokes = 0;
  private last: { x: number; y: number } | null = null;

  constructor() {
    super();
    afterNextRender(() => this.paint());
    inject(DestroyRef).onDestroy(() => (this.drawing = false));
  }

  private paint(): void {
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const styles = getComputedStyle(canvas);
    const fg = styles.getPropertyValue('--fg').trim() || '#222';
    const pop = styles.getPropertyValue('--pop').trim() || '#ccc';
    // Foil: stripes + sparkles + label.
    ctx.fillStyle = pop;
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.fillStyle = fg;
    ctx.globalAlpha = 0.12;
    for (let x = -rect.height; x < rect.width; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, rect.height);
      ctx.lineTo(x + rect.height, 0);
      ctx.lineTo(x + rect.height + 8, 0);
      ctx.lineTo(x + 8, rect.height);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = `800 ${Math.round(rect.width / 11)}px "Bricolage Grotesque Variable", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`✦ ${this.t().scratch.toUpperCase()} ✦`, rect.width / 2, rect.height / 2);
  }

  protected start(event: PointerEvent): void {
    this.drawing = true;
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.last = null;
    this.scratch(event);
  }

  protected scratch(event: PointerEvent): void {
    if (!this.drawing) return;
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const ctx = canvas.getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(28, rect.width / 9);
    ctx.beginPath();
    ctx.moveTo(this.last?.x ?? x, this.last?.y ?? y);
    ctx.lineTo(x, y);
    ctx.stroke();
    this.last = { x, y };
    if (++this.strokes % 6 === 0) {
      this.deck?.sfx('scratch');
      if (this.cleared(canvas) > 0.5) this.reveal();
    }
  }

  protected end(): void {
    this.drawing = false;
    this.last = null;
  }

  private cleared(canvas: HTMLCanvasElement): number {
    const ctx = canvas.getContext('2d')!;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 4 * 40) {
      total++;
      if (data[i] === 0) clear++;
    }
    return clear / total;
  }

  protected reveal(): void {
    if (this.revealed()) return;
    this.revealed.set(true);
    this.drawing = false;
    this.deck?.sfx('reveal');
    burst(this.ticket().nativeElement.closest('.stage') ?? this.ticket().nativeElement, { count: 70 });
    this.deck?.done();
  }
}
