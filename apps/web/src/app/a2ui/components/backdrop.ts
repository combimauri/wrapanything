import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Decorative, animated background shapes behind each story. Six variants rotate
 * with the stories so two consecutive slides never share a layout.
 */
const VARIANTS = ['blobs', 'rings', 'stars', 'stripes', 'dots', 'waves'] as const;

@Component({
  selector: 'wa-backdrop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[attr.data-variant]': 'variant()' },
  template: `
    @switch (variant()) {
      @case ('blobs') {
        <svg class="a" viewBox="0 0 200 200"><path d="M47,-62C60,-50,69,-35,73,-18C77,-1,76,17,68,32C60,47,45,58,28,66C11,74,-9,79,-27,73C-45,67,-61,50,-69,31C-77,12,-77,-9,-69,-26C-61,-43,-45,-56,-28,-67C-11,-78,7,-87,23,-82C39,-77,34,-74,47,-62Z" transform="translate(100 100)" /></svg>
        <svg class="b" viewBox="0 0 200 200"><path d="M38,-49C50,-41,61,-30,66,-16C71,-2,70,15,62,28C54,41,39,50,23,57C7,64,-10,69,-26,64C-42,59,-56,44,-64,27C-72,10,-74,-9,-67,-24C-60,-39,-44,-50,-28,-58C-12,-66,4,-71,18,-66C32,-61,26,-57,38,-49Z" transform="translate(100 100)" /></svg>
      }
      @case ('rings') {
        <div class="ring r1"></div>
        <div class="ring r2"></div>
        <div class="ring r3"></div>
      }
      @case ('stars') {
        @for (s of stars; track $index) {
          <svg class="star" viewBox="0 0 24 24" [style.left.%]="s.x" [style.top.%]="s.y" [style.width.px]="s.size" [style.animation-delay.ms]="s.delay">
            <path d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z" />
          </svg>
        }
      }
      @case ('stripes') {
        <div class="stripes"></div>
      }
      @case ('dots') {
        <div class="dots"></div>
        <div class="disc"></div>
      }
      @case ('waves') {
        <svg class="wave w1" viewBox="0 0 400 100" preserveAspectRatio="none"><path d="M0,50 C100,0 100,100 200,50 C300,0 300,100 400,50 L400,100 L0,100 Z" /></svg>
        <svg class="wave w2" viewBox="0 0 400 100" preserveAspectRatio="none"><path d="M0,50 C100,0 100,100 200,50 C300,0 300,100 400,50 L400,100 L0,100 Z" /></svg>
      }
    }
    <div class="grain"></div>
  `,
  styles: `
    :host { position: absolute; inset: 0; overflow: hidden; pointer-events: none; color: var(--pop); }
    svg { fill: currentColor; position: absolute; }
    .a { width: 85%; right: -25%; top: -12%; animation: drift 14s ease-in-out infinite alternate; }
    .b { width: 70%; left: -25%; bottom: -10%; opacity: 0.55; color: var(--fg); animation: drift 18s ease-in-out infinite alternate-reverse; }
    .ring { position: absolute; border-radius: 50%; border: 18px solid currentColor; opacity: 0.9; }
    .r1 { width: 70%; aspect-ratio: 1; right: -25%; top: -10%; animation: spin 30s linear infinite; border-style: dashed; }
    .r2 { width: 40%; aspect-ratio: 1; left: -12%; bottom: 8%; border-width: 10px; color: var(--fg); opacity: 0.3; animation: bob 6s ease-in-out infinite; }
    .r3 { width: 22%; aspect-ratio: 1; right: 12%; bottom: -6%; background: currentColor; animation: bob 5s ease-in-out infinite reverse; }
    .star { animation: twinkle 2.6s ease-in-out infinite; }
    .stripes {
      position: absolute; inset: -50%;
      background: repeating-linear-gradient(-35deg, transparent 0 38px, color-mix(in srgb, currentColor 35%, transparent) 38px 52px);
      animation: slide 18s linear infinite;
    }
    .dots {
      position: absolute; inset: 0;
      background-image: radial-gradient(color-mix(in srgb, var(--fg) 30%, transparent) 2px, transparent 2.5px);
      background-size: 22px 22px;
      mask-image: linear-gradient(to bottom, black, transparent 70%);
    }
    .disc { position: absolute; width: 95%; aspect-ratio: 1; border-radius: 50%; background: currentColor; left: 30%; bottom: -55%; animation: bob 8s ease-in-out infinite; }
    .wave { left: 0; width: 200%; height: 22%; bottom: 0; animation: wave 9s linear infinite; }
    .w2 { bottom: 6%; opacity: 0.45; color: var(--fg); animation-duration: 14s; animation-direction: reverse; }
    .grain {
      position: absolute; inset: 0; opacity: 0.16; mix-blend-mode: overlay;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    }
    @keyframes drift { to { transform: translate(-6%, 8%) rotate(25deg) scale(1.08); } }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes bob { 50% { transform: translateY(-14px) scale(1.04); } }
    @keyframes twinkle { 50% { transform: scale(0.4) rotate(45deg); opacity: 0.4; } }
    @keyframes slide { to { transform: translate(74px, 0); } }
    @keyframes wave { to { transform: translateX(-50%); } }
  `,
})
export class Backdrop {
  readonly index = input(0);
  protected readonly variant = computed(() => VARIANTS[this.index() % VARIANTS.length]);
  protected readonly stars = Array.from({ length: 9 }, (_, i) => ({
    x: (i * 37 + 11) % 92,
    y: (i * 53 + 7) % 88,
    size: 14 + ((i * 7) % 22),
    delay: i * 230,
  }));
}
