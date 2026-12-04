import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18n } from '../../i18n';
import type { StoryCoverApi } from '../catalog';
import { proxied } from '../fx/media';

/** Opening story: a spinning sticker with the avatar and a headline that builds word by word. */
@Component({
  selector: 'wa-story-cover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <div class="sticker">
      <svg viewBox="0 0 200 200" class="ring" aria-hidden="true">
        <defs><path id="circle" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0" /></defs>
        <text textLength="508" lengthAdjust="spacing"><textPath href="#circle" textLength="508" lengthAdjust="spacing">{{ ringText() }}</textPath></text>
      </svg>
      @if (avatar(); as src) {
        <img [src]="src" alt="" />
      } @else {
        <span class="initial">{{ initial() }}</span>
      }
    </div>
    <p class="wa-eyebrow">{{ props().site?.value() }}</p>
    <h1 class="wa-display">
      @for (word of words(); track $index) {
        <span class="word" [style.animation-delay.ms]="300 + $index * 110">{{ word }}&nbsp;</span>
      }
    </h1>
    @if (props().name?.value(); as name) {
      <p class="name">{{ name }}@if (props().handle?.value(); as handle) { <small>@{{ handle }}</small> }</p>
    }
    @if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
    <p class="wa-hint">👉 {{ t().tapToStart }}</p>
  `,
  styles: `
    .sticker { position: relative; width: 11rem; aspect-ratio: 1; margin-bottom: 1rem; display: grid; place-items: center; animation: wa-pop-in 700ms var(--ease-spring); }
    .ring { position: absolute; inset: 0; animation: turn 16s linear infinite; }
    .ring text { font: 800 14px var(--font-display); fill: var(--fg); text-transform: uppercase; }
    img, .initial { width: 62%; aspect-ratio: 1; border-radius: 50%; object-fit: cover; border: 4px solid var(--fg); box-shadow: 0 0 0 6px var(--pop); }
    .initial { display: grid; place-items: center; background: var(--pop); color: var(--bg); font: 800 3rem var(--font-display); }
    .word { display: inline-block; animation: wa-rise 600ms both var(--ease-spring); }
    .name { margin: 0 0 0.6rem; font-weight: 800; font-size: 1.05rem; }
    .name small { opacity: 0.7; font-weight: 600; margin-left: 0.3rem; }
    @keyframes turn { to { transform: rotate(360deg); } }
  `,
})
export class StoryCover extends CatalogComponent<typeof StoryCoverApi> {
  protected readonly t = inject(I18n).t;
  protected readonly avatar = computed(() => proxied(this.props().avatarUrl?.value()));
  protected readonly words = computed(() => (this.props().title?.value() ?? '').split(/\s+/).filter(Boolean));
  protected readonly initial = computed(() => (this.props().name?.value() ?? '?').trim().charAt(0).toUpperCase());
  protected readonly ringText = computed(() => {
    const part = `${this.props().site?.value() ?? ''} · Wrapped ${this.props().year?.value() ?? ''} · `;
    return part.repeat(2);
  });
}
