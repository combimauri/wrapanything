import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Soundtrack } from './audio/soundtrack';
import { I18n } from './i18n';

@Component({
  selector: 'wa-root',
  imports: [RouterOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <a routerLink="/" class="brand" aria-label="WrapAnything">
        <span class="bow" aria-hidden="true">🎀</span>wrap<b>anything</b>
      </a>
      <nav>
        <a routerLink="/demo" class="chip">▶ Demo</a>
        <button type="button" class="chip" (click)="soundtrack.toggleMute()" [attr.aria-label]="soundtrack.muted() ? 'Sound on' : 'Mute'">
          {{ soundtrack.muted() ? '🔇' : '🔊' }}
        </button>
        <button type="button" class="chip" (click)="i18n.toggle()">{{ i18n.locale() === 'es' ? 'EN' : 'ES' }}</button>
      </nav>
    </header>
    <main><router-outlet /></main>
  `,
  styles: `
    header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; max-width: 72rem; margin: 0 auto; padding: 1rem; }
    .brand { display: inline-flex; align-items: center; gap: 0.2rem; font-family: var(--font-display); font-weight: 600; font-size: 1.4rem; letter-spacing: -0.03em; color: inherit; text-decoration: none; }
    .brand b { font-weight: 800; }
    .bow { display: inline-block; margin-right: 0.3rem; transition: transform 300ms var(--ease-spring); }
    .brand:hover .bow { transform: rotate(-20deg) scale(1.2); }
    nav { display: flex; gap: 0.4rem; }
    nav .chip { text-decoration: none; white-space: nowrap; }
  `,
})
export class App {
  protected readonly i18n = inject(I18n);
  protected readonly soundtrack = inject(Soundtrack);
}
