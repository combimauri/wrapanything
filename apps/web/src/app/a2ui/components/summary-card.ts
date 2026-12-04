import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import type { SummaryCardApi } from '../catalog';

@Component({
  selector: 'wa-summary-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <article class="card">
      <header>
        @if (props().avatarUrl?.value(); as avatar) {
          <img [src]="avatar" alt="" referrerpolicy="no-referrer" />
        }
        <div>
          <strong>{{ props().name?.value() }}</strong>
          <small>{{ props().site?.value() }} · {{ props().year?.value() }}</small>
        </div>
      </header>
      <h2 class="wa-title">{{ props().title?.value() }}</h2>
      <ul>
        @for (line of props().lines?.value() ?? []; track $index) {
          <li>{{ line }}</li>
        }
      </ul>
      <footer>wrapanything</footer>
    </article>
  `,
  styles: `
    .card {
      text-align: left; padding: 1.25rem; border-radius: 1.25rem;
      background: var(--fg); color: var(--bg);
      box-shadow: 0 30px 80px -20px var(--accent);
    }
    header { display: flex; gap: 0.75rem; align-items: center; }
    header div { display: grid; }
    img { width: 3rem; height: 3rem; border-radius: 50%; object-fit: cover; }
    small { opacity: 0.7; }
    ul { margin: 0.75rem 0; padding-left: 1.1rem; display: grid; gap: 0.35rem; }
    footer { font-family: var(--font-display); font-weight: 800; font-size: 0.8rem; opacity: 0.6; }
  `,
})
export class SummaryCard extends CatalogComponent<typeof SummaryCardApi> {}
