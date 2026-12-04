import { CatalogComponent, ComponentHostComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import type { StoryDeckApi } from '../catalog';

/**
 * Root of every Wrapped: shows one child story at a time, Instagram-stories style.
 * Tap/click the right side (or →, space) to advance, the left side (or ←) to go back.
 */
@Component({
  selector: 'wa-story-deck',
  imports: [ComponentHostComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'deck',
    '[attr.data-accent]': 'props().accent?.value() ?? "ink"',
    tabindex: '0',
    '(keydown.arrowright)': 'next()',
    '(keydown.space)': '$event.preventDefault(); next()',
    '(keydown.arrowleft)': 'prev()',
  },
  template: `
    <div class="progress" aria-hidden="true">
      @for (child of children(); track child.id; let i = $index) {
        <span [class.done]="i < index()" [class.current]="i === index()"></span>
      }
    </div>

    @if (current(); as child) {
      <section
        class="story"
        [attr.aria-label]="(index() + 1) + ' / ' + children().length"
        aria-live="polite"
      >
        <a2ui-v09-component-host [componentKey]="child" [surfaceId]="surfaceId()" />
      </section>
    }

    <button type="button" class="nav prev" aria-label="Anterior" (click)="prev()"></button>
    <button type="button" class="nav next" aria-label="Siguiente" (click)="next()"></button>

    @if (props().footer?.value(); as footer) {
      <p class="footer">{{ footer }}</p>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      aspect-ratio: 9 / 16;
      width: min(100%, calc((100dvh - 2rem) * 9 / 16));
      margin-inline: auto;
      border-radius: 1.5rem;
      overflow: hidden;
      color: var(--fg);
      background:
        radial-gradient(120% 80% at 100% 0%, var(--accent-2) 0%, transparent 60%),
        radial-gradient(100% 70% at 0% 100%, var(--accent) 0%, transparent 65%),
        var(--bg);
      outline: none;
      user-select: none;
    }
    .progress {
      position: absolute;
      inset: 0.75rem 0.75rem auto;
      display: flex;
      gap: 4px;
      z-index: 3;
    }
    .progress span {
      flex: 1;
      height: 3px;
      border-radius: 3px;
      background: color-mix(in srgb, var(--fg) 25%, transparent);
    }
    .progress .done,
    .progress .current {
      background: var(--fg);
    }
    .story {
      position: absolute;
      inset: 0;
      display: grid;
      padding: 3rem 1.5rem 3.25rem;
      animation: enter 380ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .nav {
      position: absolute;
      top: 0;
      bottom: 0;
      z-index: 2;
      border: 0;
      background: transparent;
      cursor: pointer;
    }
    .prev { left: 0; width: 30%; }
    .next { right: 0; width: 70%; }
    .footer {
      position: absolute;
      inset: auto 1rem 0.9rem;
      margin: 0;
      font-size: 0.7rem;
      opacity: 0.65;
      text-align: center;
      z-index: 3;
      pointer-events: none;
    }
    @keyframes enter {
      from { opacity: 0; transform: translateY(12px) scale(0.98); }
    }
    @media (prefers-reduced-motion: reduce) {
      .story { animation: none; }
    }
  `,
})
export class StoryDeck extends CatalogComponent<typeof StoryDeckApi> {
  protected readonly index = signal(0);
  protected readonly children = computed(() => this.props().children?.value() ?? []);
  protected readonly current = computed(() => this.children()[this.index()]);

  protected next(): void {
    this.index.update((i) => Math.min(i + 1, this.children().length - 1));
  }

  protected prev(): void {
    this.index.update((i) => Math.max(i - 1, 0));
  }
}
