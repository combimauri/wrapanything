import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import type { StoryCoverApi } from '../catalog';

@Component({
  selector: 'wa-story-cover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    @if (props().avatarUrl?.value(); as avatar) {
      <img class="avatar" [src]="avatar" alt="" referrerpolicy="no-referrer" />
    }
    <p class="wa-eyebrow">{{ props().eyebrow?.value() }} · Wrapped {{ props().year?.value() }}</p>
    <h1 class="wa-display">{{ props().title?.value() }}</h1>
    @if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    .avatar {
      width: 7rem;
      height: 7rem;
      border-radius: 50%;
      object-fit: cover;
      margin-inline: auto;
      box-shadow: 0 0 0 4px var(--fg), 0 20px 60px -10px var(--accent);
      animation: pop 600ms cubic-bezier(0.2, 1.4, 0.4, 1);
    }
    @keyframes pop { from { transform: scale(0.4); opacity: 0; } }
  `,
})
export class StoryCover extends CatalogComponent<typeof StoryCoverApi> {}
