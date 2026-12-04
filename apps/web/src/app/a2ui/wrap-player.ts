import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import type { A2uiMessage } from '@wrapanything/core';
import { Soundtrack } from '../audio/soundtrack';
import { I18n } from '../i18n';
import { WrappedSurface } from './wrapped-surface';

/**
 * A Wrapped behind a "tap to start" gate. Browsers only allow audio after a gesture,
 * and a Wrapped without its music is half the fun.
 */
@Component({
  selector: 'wa-wrap-player',
  imports: [WrappedSurface],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (started()) {
      <wa-wrapped-surface [messages]="messages()" />
    } @else {
      <button type="button" class="gate" (click)="start()">
        <span class="disc" aria-hidden="true">▶</span>
        <strong>{{ heading() }}</strong>
        <span>{{ t().start }} · 🔊 {{ t().soundOn }}</span>
      </button>
    }
  `,
  styles: `
    :host { display: block; }
    .gate {
      display: grid; place-items: center; align-content: center; gap: 1rem; cursor: pointer;
      aspect-ratio: 9 / 16; width: min(100%, calc((100dvh - 10rem) * 9 / 16)); margin-inline: auto;
      border: 3px solid var(--night); border-radius: 1.6rem; padding: 2rem; text-align: center;
      background:
        radial-gradient(circle at 20% 15%, var(--c-pink) 0 18%, transparent 19%),
        radial-gradient(circle at 85% 80%, var(--c-sky) 0 22%, transparent 23%),
        radial-gradient(circle at 80% 18%, var(--c-sun) 0 9%, transparent 10%),
        var(--c-violet);
      color: #fff; box-shadow: var(--shadow-pop);
    }
    .disc { width: 6rem; height: 6rem; border-radius: 50%; display: grid; place-items: center; font-size: 2.2rem; background: var(--c-sun); color: var(--night); border: 3px solid var(--night); animation: wa-pulse 1.4s ease-in-out infinite; }
    strong { font: 800 clamp(1.8rem, 7vw, 2.6rem)/1 var(--font-display); font-stretch: 80%; text-wrap: balance; }
    span { font-weight: 700; }
  `,
})
export class WrapPlayer {
  readonly messages = input.required<A2uiMessage[]>();
  readonly heading = input('');
  protected readonly t = inject(I18n).t;
  private readonly soundtrack = inject(Soundtrack);
  protected readonly started = signal(false);

  protected start(): void {
    this.soundtrack.unlock();
    this.started.set(true);
  }
}
