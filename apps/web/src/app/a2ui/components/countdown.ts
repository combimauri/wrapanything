import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import type { RankingItem } from '@wrapanything/core';
import { I18n } from '../../i18n';
import type { CountdownApi } from '../catalog';
import { burst } from '../fx/confetti';
import { DeckControl } from '../fx/deck-control';
import { formatNumber, proxied } from '../fx/media';

/** Top 5 face down. Each tap flips the next card, from #5 up to a big #1 reveal. */
@Component({
  selector: 'wa-countdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    <ol data-interactive role="button" tabindex="0" [attr.aria-label]="t().revealNext" (click)="revealNext()" (keydown.enter)="revealNext()" (keydown.space)="$event.preventDefault(); $event.stopPropagation(); revealNext()">
      @for (item of items(); track $index; let i = $index) {
        <li [style.--i]="i">
          <div class="card" [class.open]="isOpen(i)" [class.first]="i === 0">
          <div class="face back">
            <span class="rank">#{{ i + 1 }}</span>
            <span class="q">?</span>
          </div>
          <div class="face front">
            <span class="rank">{{ i + 1 }}</span>
            @if (img(item); as src) { <img [src]="src" alt="" /> }
            <span class="text">
              <strong>{{ item.label }}</strong>
              @if (item.sub) { <small>{{ item.sub }}</small> }
            </span>
            @if (item.value !== undefined && item.value !== null) {
              <span class="value">{{ fmt(item.value) }} {{ props().unit?.value() }}</span>
            }
          </div>
          </div>
        </li>
      }
    </ol>
    @if (revealed() < items().length) {
      <div class="hints">
        <p class="wa-hint">👆 {{ t().revealNext }} ({{ items().length - revealed() }})</p>
        <button type="button" class="skip" (click)="revealAll()">{{ t().revealAll }}</button>
      </div>
    } @else if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    ol { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.45rem; cursor: pointer; perspective: 900px; }
    li { animation: wa-rise 400ms both var(--ease-out); animation-delay: calc(var(--i) * 70ms); }
    .card { position: relative; height: clamp(2.9rem, 11cqb, 4rem); transform-style: preserve-3d; transition: transform 600ms var(--ease-spring); }
    .card.open { transform: rotateX(180deg); }
    .face { position: absolute; inset: 0; display: flex; align-items: center; gap: 0.7rem; padding: 0.4rem 0.8rem; border-radius: 1rem; border: 3px solid var(--fg); backface-visibility: hidden; }
    .back { background: repeating-linear-gradient(45deg, var(--bg) 0 10px, color-mix(in srgb, var(--fg) 12%, var(--bg)) 10px 20px); justify-content: space-between; }
    .back .q { font: 800 1.8rem var(--font-display); }
    .front { transform: rotateX(180deg); background: var(--fg); color: var(--bg); }
    .first .front { background: var(--pop); color: var(--bg); box-shadow: 0 0 0 4px var(--fg); }
    .rank { font: 800 1.7rem var(--font-display); min-width: 1.6rem; text-align: center; }
    img { width: 2.8rem; height: 2.8rem; border-radius: 0.5rem; object-fit: cover; flex: none; }
    .text { display: grid; min-width: 0; flex: 1; }
    strong, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    small { opacity: 0.75; font-weight: 600; }
    .value { font-size: 0.8rem; font-weight: 800; white-space: nowrap; }
    .hints { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-top: 0.4rem; }
    .hints .wa-hint { margin: 0; }
    .skip { margin-top: 0; background: none; border: 0; color: inherit; text-decoration: underline; font-weight: 700; cursor: pointer; opacity: 0.8; }
  `,
})
export class Countdown extends CatalogComponent<typeof CountdownApi> {
  protected readonly t = inject(I18n).t;
  private readonly locale = inject(I18n).locale;
  private readonly deck = inject(DeckControl, { optional: true });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly items = computed(() => ((this.props().items?.value() as RankingItem[] | undefined) ?? []).slice(0, 5));
  /** How many cards are face up, counted from the bottom (#5 first). */
  protected readonly revealed = signal(0);

  protected isOpen(i: number): boolean {
    return i >= this.items().length - this.revealed();
  }

  protected revealNext(): void {
    const total = this.items().length;
    if (this.revealed() >= total) return;
    this.revealed.update((n) => n + 1);
    if (this.revealed() === total) this.finish();
    else this.deck?.sfx(this.revealed() === total - 1 ? 'drumroll' : 'tick');
  }

  protected revealAll(): void {
    this.revealed.set(this.items().length);
    this.finish();
  }

  private finish(): void {
    this.deck?.sfx('reveal');
    burst(this.el.nativeElement.closest('.stage') ?? this.el.nativeElement, { y: 140, count: 60 });
    this.deck?.done();
  }

  protected img(item: RankingItem): string {
    return proxied(item.imageUrl);
  }

  protected fmt(n: number): string {
    return formatNumber(n, this.locale(), true);
  }
}
