import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { I18n } from './i18n';

@Component({
  selector: 'wa-root',
  imports: [RouterOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <a routerLink="/" class="brand">wrap<span>anything</span></a>
      <button type="button" class="chip" (click)="i18n.toggle()">{{ i18n.locale() === 'es' ? 'EN' : 'ES' }}</button>
    </header>
    <main><router-outlet /></main>
  `,
  styles: `
    header { display: flex; justify-content: space-between; align-items: center; padding: 1rem; }
    .brand { font-family: var(--font-display); font-weight: 800; font-size: 1.25rem; color: inherit; text-decoration: none; }
    .brand span { color: var(--accent-2); }
  `,
})
export class App {
  protected readonly i18n = inject(I18n);
}
