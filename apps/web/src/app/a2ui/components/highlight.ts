import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { I18n } from '../../i18n';
import type { HighlightApi } from '../catalog';
import { DeckControl } from '../fx/deck-control';
import { proxied } from '../fx/media';

/** A collectible card: tilts with your finger (holographic sheen) and flips to show details. */
@Component({
  selector: 'wa-highlight',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <p class="wa-eyebrow">{{ props().title?.value() }}</p>
    <div
      class="scene"
      data-interactive
      (pointermove)="tilt($event)"
      (pointerleave)="rx.set(0); ry.set(0)"
      role="button"
      tabindex="0"
      [attr.aria-label]="t().flip"
      (click)="flip()"
      (keydown.enter)="flip()"
      (keydown.space)="$event.preventDefault(); $event.stopPropagation(); flip()"
    >
      <div class="card" [class.flipped]="flipped()" [style.transform]="transform()" [style.--mx.%]="50 + ry() * 2" [style.--my.%]="50 - rx() * 2">
        <div class="face front">
          @if (image(); as src) {
            <img [src]="src" alt="" />
          } @else {
            <span class="emoji">✦</span>
          }
          <strong class="name">{{ props().itemTitle?.value() }}</strong>
          @if (props().itemBody?.value(); as detail) { <span class="detail">{{ detail }}</span> }
          <span class="shine"></span>
        </div>
        <div class="face back">
          <strong class="name">{{ props().itemTitle?.value() }}</strong>
          @if (props().itemBody?.value(); as detail) { <p>{{ detail }}</p> }
          @if (props().date?.value(); as date) { <time>{{ date }}</time> }
          @if (props().url?.value(); as url) {
            <a [href]="url" target="_blank" rel="noopener noreferrer" (click)="$event.stopPropagation()">{{ t().open }} ↗</a>
          }
        </div>
      </div>
    </div>
    <p class="wa-hint">🔄 {{ t().flip }}</p>
    @if (props().body?.value(); as body) { <p class="wa-body">{{ body }}</p> }
  `,
  styles: `
    .scene { perspective: 900px; width: min(78%, 17rem); margin: 0.6rem 0; cursor: pointer; touch-action: none; }
    .card { position: relative; aspect-ratio: 5 / 7; transform-style: preserve-3d; transition: transform 500ms var(--ease-spring); animation: deal 800ms var(--ease-spring); }
    .face {
      position: absolute; inset: 0; border-radius: 1.2rem; border: 4px solid var(--fg); overflow: hidden; backface-visibility: hidden;
      display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 0.3rem; padding: 0.9rem;
      background: var(--pop); color: var(--bg); box-shadow: 10px 10px 0 var(--fg);
    }
    .front img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .front img + .name, .front img ~ .detail { position: relative; background: var(--fg); color: var(--bg); padding: 0.2rem 0.5rem; border-radius: 0.4rem; }
    .emoji { position: absolute; top: 18%; font-size: 6rem; color: var(--bg); }
    .name { font: 800 1.35rem var(--font-display); line-height: 1; text-wrap: balance; }
    .detail { font-size: 0.85rem; font-weight: 700; }
    .shine {
      position: absolute; inset: 0; pointer-events: none; mix-blend-mode: color-dodge; opacity: 0.55;
      background: radial-gradient(circle at var(--mx) var(--my), rgb(255 255 255 / 0.8), transparent 40%),
        linear-gradient(115deg, transparent 30%, rgb(255 0 200 / 0.35), rgb(0 255 230 / 0.35), rgb(255 255 0 / 0.3), transparent 70%);
      background-size: 100% 100%, 250% 250%; background-position: center, var(--mx) var(--my);
    }
    .back { transform: rotateY(180deg); justify-content: center; background: var(--fg); color: var(--bg); text-align: center; }
    .back p { margin: 0; font-weight: 600; }
    .back time { font-size: 0.8rem; opacity: 0.8; }
    .back a { margin-top: 0.6rem; color: inherit; font-weight: 800; }
    @keyframes deal { from { transform: translateY(80px) rotate(-14deg) scale(0.7); opacity: 0; } }
  `,
})
export class Highlight extends CatalogComponent<typeof HighlightApi> {
  protected readonly t = inject(I18n).t;
  private readonly deck = inject(DeckControl, { optional: true });
  protected readonly image = computed(() => proxied(this.props().imageUrl?.value()));
  protected readonly rx = signal(0);
  protected readonly ry = signal(0);
  protected readonly flipped = signal(false);
  protected readonly transform = computed(() => `rotateX(${this.rx()}deg) rotateY(${this.ry() + (this.flipped() ? 180 : 0)}deg)`);

  protected tilt(event: PointerEvent): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.ry.set(((event.clientX - rect.left) / rect.width - 0.5) * 24);
    this.rx.set(-((event.clientY - rect.top) / rect.height - 0.5) * 24);
  }

  protected flip(): void {
    this.flipped.update((f) => !f);
    this.deck?.sfx('swoosh');
  }
}
