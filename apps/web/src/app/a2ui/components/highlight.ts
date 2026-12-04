import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import type { HighlightApi } from '../catalog';

@Component({
  selector: 'wa-highlight',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <p class="wa-eyebrow">{{ props().title?.value() }}</p>
    <figure>
      @if (props().imageUrl?.value(); as img) {
        <img [src]="img" alt="" referrerpolicy="no-referrer" />
      }
      <figcaption>
        <strong class="wa-title">{{ props().itemTitle?.value() }}</strong>
        @if (props().itemBody?.value(); as detail) {
          <span>{{ detail }}</span>
        }
        @if (props().date?.value(); as date) {
          <time>{{ date }}</time>
        }
      </figcaption>
    </figure>
    @if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    figure {
      margin: 1rem 0; padding: 1rem; border-radius: 1.25rem; display: grid; gap: 0.75rem;
      background: color-mix(in srgb, var(--fg) 10%, transparent);
      transform: rotate(-2deg); animation: tilt 700ms cubic-bezier(0.2, 1.3, 0.4, 1);
    }
    img { width: 100%; max-height: 38cqb; object-fit: cover; border-radius: 0.75rem; }
    figcaption { display: grid; gap: 0.35rem; }
    time { font-size: 0.75rem; opacity: 0.7; }
    @keyframes tilt { from { transform: rotate(8deg) scale(0.8); opacity: 0; } }
  `,
})
export class Highlight extends CatalogComponent<typeof HighlightApi> {}
