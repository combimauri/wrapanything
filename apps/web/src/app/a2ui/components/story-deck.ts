import { CatalogComponent, ComponentHostComponent } from '@a2ui/angular';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { Theme } from '@wrapanything/core';
import { Soundtrack } from '../../audio/soundtrack';
import { StoryExport } from '../../export/story-export';
import { I18n } from '../../i18n';
import type { StoryDeckApi } from '../catalog';
import { DeckControl } from '../fx/deck-control';
import { Backdrop } from './backdrop';

const TRANSITIONS = ['rise', 'zoom', 'swipe', 'spin'] as const;
const DURATION = 7_000;
const AFTER_INTERACTION = 6_000;

/**
 * Root of every Wrapped. Plays the stories like Instagram: autoplay with progress bars,
 * hold to pause, tap left/right to move. Interactive stories hold the autoplay until the
 * person plays with them. Every story gets its own tone of the theme, an animated
 * backdrop and an entrance; the soundtrack follows along. Any story can be exported as
 * a 1080×1920 image.
 */
@Component({
  selector: 'wa-story-deck',
  imports: [ComponentHostComponent, Backdrop],
  providers: [DeckControl],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'deck',
    '[attr.data-theme]': 'theme()',
    '[attr.data-tone]': 'tone()',
    '[class.exporting]': 'exportState() === "working"',
    tabindex: '0',
    '(keydown.arrowright)': 'next()',
    '(keydown.space)': '$event.preventDefault(); togglePause()',
    '(keydown.arrowleft)': 'prev()',
    '(keydown.m)': 'soundtrack.toggleMute()',
  },
  template: `
    <div
      class="stage"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="release()"
      (pointerleave)="release()"
    >
      <wa-backdrop [index]="index()" />

      <div class="progress" data-export-ignore aria-hidden="true">
        @for (child of children(); track child.id; let i = $index) {
          <span><i [style.transform]="'scaleX(' + (i < index() ? 1 : i === index() ? progress() : 0) + ')'"></i></span>
        }
      </div>

      <div class="controls" data-export-ignore>
        <button type="button" class="ctl" (click)="togglePause()" [attr.aria-label]="paused() ? t().deck.play : t().deck.pause">
          {{ paused() ? '▶' : '❚❚' }}
        </button>
        <button type="button" class="ctl" (click)="soundtrack.toggleMute()" [attr.aria-label]="soundtrack.muted() ? t().deck.unmute : t().deck.mute">
          {{ soundtrack.muted() ? '🔇' : '🔊' }}
        </button>
        <button type="button" class="ctl share" (click)="exportStory()" [attr.aria-label]="t().deck.shareStory">⤴</button>
      </div>

      @for (child of shown(); track child.id) {
        <section
          class="story"
          [attr.data-transition]="transition()"
          [attr.aria-label]="index() + 1 + ' / ' + children().length"
          aria-live="polite"
        >
          <a2ui-v09-component-host [componentKey]="child" [surfaceId]="surfaceId()" />
        </section>
      }

      @if (control.waiting()) {
        <p class="waiting" data-export-ignore>🎮 {{ t().deck.tapToPlay }}</p>
      } @else if (isLast()) {
        <button type="button" class="replay" data-export-ignore (click)="goTo(0)">↺ {{ t().deck.replay }}</button>
      }

      <p class="brand">wrap<b>anything</b></p>
      @if (props().footer?.value(); as footer) {
        <p class="footer">{{ footer }}</p>
      }
    </div>

    <dialog #dialog class="export" data-export-ignore (close)="closeExport()">
      @switch (exportState()) {
        @case ('working') { <p class="busy">{{ t().deck.exporting }}</p> }
        @case ('error') { <p class="busy">{{ t().deck.exportError }}</p> }
        @case ('ready') {
          <img [src]="exportUrl()" alt="" />
          <div class="row">
            @if (canShare) {
              <button type="button" class="btn primary" (click)="shareImage()">{{ t().deck.shareImage }}</button>
            }
            <button type="button" class="btn" (click)="downloadImage()">{{ t().deck.download }}</button>
          </div>
        }
      }
      <button type="button" class="close" (click)="dialog.close()" [attr.aria-label]="t().deck.close">✕</button>
    </dialog>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      aspect-ratio: 9 / 16;
      width: min(100%, calc((100dvh - 10rem) * 9 / 16));
      margin-inline: auto;
      border-radius: 1.6rem;
      overflow: hidden;
      outline: none;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
      background: var(--bg);
      color: var(--fg);
      transition: background-color 500ms var(--ease-out), color 500ms var(--ease-out);
      box-shadow: 0 30px 80px -30px rgb(0 0 0 / 0.6);
    }
    :host(.exporting) { border-radius: 0; box-shadow: none; }
    .stage { position: absolute; inset: 0; }
    .progress { position: absolute; inset: 0.7rem 0.8rem auto; display: flex; gap: 4px; z-index: 5; }
    .progress span { flex: 1; height: 4px; border-radius: 4px; overflow: hidden; background: color-mix(in srgb, var(--fg) 28%, transparent); }
    .progress i { display: block; height: 100%; background: var(--fg); transform-origin: left; }
    .controls { position: absolute; top: 1.35rem; right: 0.6rem; z-index: 6; display: flex; gap: 0.3rem; }
    .ctl {
      width: 2.2rem; height: 2.2rem; border-radius: 50%; border: 0; cursor: pointer;
      background: color-mix(in srgb, var(--fg) 16%, transparent); color: var(--fg); font-size: 0.85rem; font-weight: 900;
      backdrop-filter: blur(6px);
    }
    .ctl.share { background: var(--fg); color: var(--bg); font-size: 1.1rem; }
    .story { position: absolute; inset: 0; padding: 4rem 1.4rem 3.4rem; z-index: 2; }
    .story[data-transition='rise'] { animation: rise 520ms var(--ease-spring); }
    .story[data-transition='zoom'] { animation: zoom 520ms var(--ease-spring); }
    .story[data-transition='swipe'] { animation: swipe 480ms var(--ease-out); }
    .story[data-transition='spin'] { animation: spin 600ms var(--ease-spring); }
    .waiting, .replay {
      position: absolute; left: 0.8rem; top: 1.55rem; z-index: 6; margin: 0;
      padding: 0.4rem 0.9rem; border-radius: 999px; border: 0; white-space: nowrap;
      background: var(--fg); color: var(--bg); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.04em;
      animation: wa-pulse 1.6s ease-in-out infinite;
    }
    .replay { cursor: pointer; animation: none; }
    .brand, .footer { position: absolute; bottom: 0.9rem; margin: 0; z-index: 3; font-size: 0.68rem; opacity: 0.8; pointer-events: none; }
    .brand { left: 1rem; font-family: var(--font-display); font-weight: 600; font-size: 0.85rem; letter-spacing: -0.02em; }
    .brand b { font-weight: 800; }
    .footer { right: 1rem; max-width: 55%; text-align: right; }
    dialog.export {
      border: 0; border-radius: 1.4rem; padding: 1.2rem; width: min(92vw, 380px);
      background: var(--paper); color: var(--night); box-shadow: var(--shadow-pop);
    }
    dialog::backdrop { background: rgb(18 13 29 / 0.7); backdrop-filter: blur(4px); }
    dialog img { display: block; width: 100%; border-radius: 0.8rem; border: 2.5px solid var(--night); }
    dialog .row { display: flex; gap: 0.5rem; justify-content: center; margin-top: 1rem; flex-wrap: wrap; }
    dialog .busy { margin: 2rem 1rem; text-align: center; font-weight: 700; }
    dialog .close { position: absolute; top: 0.4rem; right: 0.4rem; border: 0; background: none; font-size: 1.2rem; cursor: pointer; }
    @keyframes rise { from { opacity: 0; transform: translateY(40px) rotate(2deg); } }
    @keyframes zoom { from { opacity: 0; transform: scale(0.82); } }
    @keyframes swipe { from { opacity: 0; transform: translateX(60px) skewX(-6deg); } }
    @keyframes spin { from { opacity: 0; transform: rotate(-8deg) scale(0.9); } }
  `,
})
export class StoryDeck extends CatalogComponent<typeof StoryDeckApi> {
  protected readonly control = inject(DeckControl);
  protected readonly soundtrack = inject(Soundtrack);
  protected readonly t = inject(I18n).t;
  private readonly exporter = inject(StoryExport);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly index = signal(0);
  protected readonly progress = signal(0);
  protected readonly paused = signal(false);
  private readonly holding = signal(false);
  protected readonly exportState = signal<'idle' | 'working' | 'ready' | 'error'>('idle');
  protected readonly exportUrl = signal('');
  private exportBlob?: Blob;
  protected readonly canShare = this.exporter.canShareFiles();

  protected readonly theme = computed(() => (this.props().theme?.value() ?? 'sunset') as Theme);
  protected readonly children = computed(() => this.props().children?.value() ?? []);
  protected readonly current = computed(() => this.children()[this.index()]);
  protected readonly shown = computed(() => (this.current() ? [this.current()!] : []));
  protected readonly tone = computed(() => this.index() % 5);
  protected readonly transition = computed(() => TRANSITIONS[this.index() % TRANSITIONS.length]);
  protected readonly isLast = computed(() => this.index() === this.children().length - 1);
  private readonly interactive = computed(() => new Set(this.props().interactive?.value() ?? []));

  private pressTimer?: ReturnType<typeof setTimeout>;
  private frame = 0;
  private duration = DURATION;

  constructor() {
    super();
    // Story changed: reset the timer, tell the music and the interactive stories.
    effect(() => {
      const i = this.index();
      const child = this.current();
      untracked(() => {
        this.progress.set(0);
        this.duration = DURATION;
        this.control.waiting.set(!!child && this.interactive().has(child.id));
        this.soundtrack.setProgress(i, this.children().length);
        if (i > 0) this.soundtrack.sfx('swoosh');
      });
    });
    // An interactive story finished: give the person time to enjoy the result.
    effect(() => {
      if (this.control.doneAt()) {
        untracked(() => {
          this.progress.set(0);
          this.duration = AFTER_INTERACTION;
        });
      }
    });
    effect(() => {
      if (this.control.exportRequest()) untracked(() => void this.exportStory());
    });
    effect(() => {
      const theme = this.theme();
      untracked(() => this.soundtrack.start(theme));
    });

    afterNextRender(() => {
      let last = performance.now();
      const loop = (now: number) => {
        const dt = now - last;
        last = now;
        if (!this.paused() && !this.holding() && !this.control.waiting() && this.exportState() === 'idle' && !document.hidden && !this.isLast()) {
          const p = this.progress() + dt / this.duration;
          if (p >= 1) this.next();
          else this.progress.set(p);
        }
        this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);
      this.host.nativeElement.focus({ preventScroll: true });
    });

    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.soundtrack.stop();
      if (this.exportUrl()) URL.revokeObjectURL(this.exportUrl());
    });
  }

  protected next(): void {
    if (this.index() < this.children().length - 1) this.index.update((i) => i + 1);
    else this.progress.set(1);
  }

  protected prev(): void {
    this.index.update((i) => Math.max(i - 1, 0));
  }

  protected goTo(i: number): void {
    this.index.set(i);
  }

  protected togglePause(): void {
    this.paused.update((p) => !p);
  }

  // Tap zones: left third = back, the rest = forward. Pressing and holding pauses.
  // Taps on anything interactive inside a story are left alone.
  protected onPointerDown(event: PointerEvent): void {
    this.soundtrack.unlock();
    if (this.isInteractiveTarget(event)) return;
    this.pressTimer = setTimeout(() => this.holding.set(true), 220);
  }

  protected onPointerUp(event: PointerEvent): void {
    clearTimeout(this.pressTimer);
    if (this.holding()) {
      this.holding.set(false);
      return;
    }
    if (this.isInteractiveTarget(event)) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (event.clientX - rect.left < rect.width * 0.3) this.prev();
    else this.next();
  }

  protected release(): void {
    clearTimeout(this.pressTimer);
    this.holding.set(false);
  }

  private isInteractiveTarget(event: Event): boolean {
    return !!(event.target as Element | null)?.closest?.('button, a, input, canvas, dialog, [data-interactive]');
  }

  // ------------------------------------------------------------------ export

  protected async exportStory(): Promise<void> {
    this.exportState.set('working');
    this.dialog().nativeElement.showModal();
    this.soundtrack.duck(true);
    try {
      this.exportBlob = await this.exporter.toBlob(this.host.nativeElement);
      if (this.exportUrl()) URL.revokeObjectURL(this.exportUrl());
      this.exportUrl.set(URL.createObjectURL(this.exportBlob));
      this.exportState.set('ready');
      this.soundtrack.sfx('sparkle');
    } catch {
      this.exportState.set('error');
    }
  }

  protected async shareImage(): Promise<void> {
    if (this.exportBlob) await this.exporter.share(this.exportBlob, this.filename(), 'WrapAnything');
  }

  protected downloadImage(): void {
    if (this.exportBlob) this.exporter.download(this.exportBlob, this.filename());
  }

  protected closeExport(): void {
    this.exportState.set('idle');
    this.soundtrack.duck(false);
  }

  private filename(): string {
    return `wrapanything-${this.index() + 1}.png`;
  }
}
