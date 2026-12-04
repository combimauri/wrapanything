import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { I18n } from '../../i18n';
import type { SummaryCardApi } from '../catalog';
import { burst } from '../fx/confetti';
import { DeckControl } from '../fx/deck-control';
import { proxied } from '../fx/media';

/** The finale: a collectible card you can restyle (five tones) and share as an image. */
@Component({
  selector: 'wa-summary-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <article class="card" [attr.data-tone]="style()">
      <header>
        @if (avatar(); as src) { <img [src]="src" alt="" /> } @else { <span class="avatar">{{ initial() }}</span> }
        <div>
          <strong>{{ props().name?.value() }}</strong>
          <small>{{ props().site?.value() }} · {{ props().year?.value() }}</small>
        </div>
        <span class="year">{{ props().year?.value() }}</span>
      </header>
      <h2 class="wa-title">{{ props().title?.value() }}</h2>
      <ul>
        @for (line of props().lines?.value() ?? []; track $index) {
          <li [style.animation-delay.ms]="300 + $index * 120">{{ line }}</li>
        }
      </ul>
      <footer>wrap<b>anything</b></footer>
    </article>
    <div class="tools" data-export-ignore data-interactive>
      <span>{{ t().cardStyle }}</span>
      @for (s of styles; track s) {
        <button type="button" class="swatch" [attr.data-tone]="s" [class.on]="style() === s" (click)="restyle(s)" [attr.aria-label]="t().cardStyle + ' ' + (s + 1)"></button>
      }
    </div>
    <button type="button" class="share" data-export-ignore (click)="share()">⤴ {{ t().shareCard }}</button>
  `,
  styles: `
    .card {
      position: relative; width: 100%; text-align: left; padding: 1.1rem 1.1rem 0.9rem; border-radius: 1.4rem; overflow: hidden;
      background: var(--bg); color: var(--fg); border: 4px solid var(--fg); box-shadow: 10px 10px 0 var(--fg);
      animation: deal 900ms var(--ease-spring);
    }
    .card::after {
      content: ''; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: soft-light;
      background: linear-gradient(115deg, transparent 35%, rgb(255 255 255 / 0.55) 50%, transparent 65%);
      background-size: 250% 100%; animation: sheen 3.5s ease-in-out infinite;
    }
    header { display: flex; gap: 0.7rem; align-items: center; }
    header div { display: grid; flex: 1; min-width: 0; }
    header strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    img, .avatar { width: 3.2rem; height: 3.2rem; border-radius: 50%; object-fit: cover; border: 3px solid var(--fg); flex: none; }
    .avatar { display: grid; place-items: center; background: var(--pop); color: var(--bg); font: 800 1.4rem var(--font-display); }
    small { opacity: 0.75; font-weight: 600; }
    .year { font: 800 1.6rem var(--font-display); color: var(--pop); -webkit-text-stroke: 1.5px var(--fg); paint-order: stroke fill; }
    .wa-title { margin-top: 0.9rem; }
    ul { margin: 0.4rem 0 0.8rem; padding: 0; list-style: none; display: grid; gap: 0.35rem; }
    li { padding: 0.35rem 0.6rem; border-radius: 0.6rem; background: color-mix(in srgb, var(--fg) 12%, transparent); font-weight: 700; font-size: 0.9rem; animation: wa-rise 500ms both var(--ease-out); }
    li:first-child { background: var(--pop); color: var(--bg); }
    footer { font: 600 0.85rem var(--font-display); opacity: 0.8; }
    footer b { font-weight: 800; }
    .tools { display: flex; align-items: center; gap: 0.4rem; margin-top: 1.2rem; font-size: 0.75rem; font-weight: 800; text-transform: uppercase; }
    .swatch { width: 1.7rem; height: 1.7rem; border-radius: 50%; border: 3px solid var(--fg); background: var(--bg); cursor: pointer; box-shadow: inset 0 0 0 5px var(--pop); }
    .swatch.on { transform: scale(1.2); }
    .share { margin-top: 0.8rem; cursor: pointer; border: 3px solid var(--fg); border-radius: 999px; padding: 0.6rem 1.2rem; background: var(--fg); color: var(--bg); font-weight: 800; }
    @keyframes deal { from { transform: translateY(120px) rotate(10deg) scale(0.6); opacity: 0; } }
    @keyframes sheen { 0%, 100% { background-position: 120% 0; } 50% { background-position: -20% 0; } }
  `,
})
export class SummaryCard extends CatalogComponent<typeof SummaryCardApi> {
  protected readonly t = inject(I18n).t;
  private readonly deck = inject(DeckControl, { optional: true });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly styles = [0, 1, 2, 3, 4];
  protected readonly style = signal(2);
  protected readonly avatar = computed(() => proxied(this.props().avatarUrl?.value()));
  protected readonly initial = computed(() => (this.props().name?.value() ?? '?').trim().charAt(0).toUpperCase());

  constructor() {
    super();
    afterNextRender(() => {
      setTimeout(() => {
        this.deck?.sfx('reveal');
        burst(this.el.nativeElement.closest('.stage') ?? this.el.nativeElement, { y: 80, count: 90 });
      }, 500);
    });
  }

  protected restyle(s: number): void {
    this.style.set(s);
    this.deck?.sfx('pop');
  }

  protected share(): void {
    this.deck?.requestExport();
  }
}
