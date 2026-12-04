import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import type { SourceKind } from '@wrapanything/core';
import { I18n } from '../i18n';
import { NanoPlanner } from '../planner/nano-planner';
import type { Phase } from '../planner/wrapped-generator';

/** Full-screen, source-flavored loading show while we read and write the Wrapped. */
@Component({
  selector: 'wa-loader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-theme]': '"cosmic"', '[attr.data-tone]': 'tick() % 5', role: 'status', 'aria-live': 'polite' },
  template: `
    <div class="shapes" aria-hidden="true">
      <span class="s1"></span><span class="s2"></span><span class="s3"></span><span class="s4"></span>
    </div>
    <div class="box">
      <div class="gift" aria-hidden="true">🎁</div>
      @for (line of [line()]; track line) {
        <p class="line">{{ line }}</p>
      }
      <ol class="steps">
        @for (step of t().steps; track step; let i = $index) {
          <li [class.on]="i <= stepIndex()" [class.now]="i === stepIndex()">{{ step }}</li>
        }
      </ol>
    </div>
  `,
  styles: `
    :host {
      position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; overflow: hidden;
      background: var(--bg); color: var(--fg); transition: background-color 600ms, color 600ms;
    }
    .shapes span { position: absolute; border-radius: 50%; background: var(--pop); animation: float 6s ease-in-out infinite; }
    .s1 { width: 40vmax; height: 40vmax; left: -12vmax; top: -12vmax; }
    .s2 { width: 22vmax; height: 22vmax; right: -6vmax; top: 20vh; background: var(--fg) !important; opacity: 0.25; animation-delay: -2s !important; }
    .s3 { width: 30vmax; height: 30vmax; right: 10vw; bottom: -18vmax; border-radius: 30% !important; animation-duration: 9s !important; }
    .s4 { width: 8vmax; height: 8vmax; left: 20vw; bottom: 15vh; background: var(--fg) !important; }
    .box { position: relative; text-align: center; padding: 1rem; display: grid; justify-items: center; gap: 1.2rem; }
    .gift { font-size: 5rem; animation: wobble 1s ease-in-out infinite; }
    .line { margin: 0; font: 800 clamp(2rem, 7vw, 4rem)/1 var(--font-display); font-stretch: 80%; letter-spacing: -0.03em; animation: wa-rise 500ms var(--ease-spring); max-width: 16ch; text-wrap: balance; }
    .steps { list-style: none; padding: 0; margin: 0; display: flex; gap: 0.5rem; }
    .steps li { padding: 0.35rem 0.8rem; border-radius: 999px; border: 2.5px solid var(--fg); font-weight: 800; font-size: 0.85rem; opacity: 0.45; }
    .steps li.on { opacity: 1; }
    .steps li.now { background: var(--fg); color: var(--bg); animation: wa-pulse 1.2s ease-in-out infinite; }
    @keyframes float { 50% { transform: translate(3vmax, 4vmax) scale(1.1) rotate(20deg); } }
    @keyframes wobble { 25% { transform: rotate(-12deg) scale(1.05); } 75% { transform: rotate(12deg) scale(0.95); } }
  `,
})
export class Loader {
  readonly phase = input.required<Phase>();
  readonly kind = input<SourceKind>('generic');
  protected readonly t = inject(I18n).t;
  private readonly nano = inject(NanoPlanner);
  protected readonly tick = signal(0);
  protected readonly stepIndex = computed(() => (this.phase() === 'reading' ? 0 : this.phase() === 'thinking' ? 1 : 2));
  protected readonly line = computed(() => {
    const progress = this.nano.downloadProgress();
    if (progress != null) return this.t().downloading(progress);
    const pool = this.phase() === 'reading' ? this.t().loading[this.kind()] : this.t().thinking;
    return pool[this.tick() % pool.length];
  });

  constructor() {
    const timer = setInterval(() => this.tick.update((n) => n + 1), 1500);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
