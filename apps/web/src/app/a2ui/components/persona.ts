import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n } from '../../i18n';
import type { PersonaApi } from '../catalog';

/** The archetype the model invents from the data ("La lechuza nocturna", "The Rewatcher"…). */
@Component({
  selector: 'wa-persona',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story wa-center' },
  template: `
    <span class="emoji" aria-hidden="true">{{ props().emoji?.value() }}</span>
    <p class="wa-eyebrow">{{ i18n.t().personaEyebrow }}</p>
    <h2 class="wa-display">{{ props().title?.value() }}</h2>
    @if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    .emoji { font-size: 6rem; line-height: 1; animation: spin 900ms cubic-bezier(0.2, 1.2, 0.4, 1); }
    @keyframes spin { from { transform: rotate(-200deg) scale(0); } }
  `,
})
export class Persona extends CatalogComponent<typeof PersonaApi> {
  protected readonly i18n = inject(I18n);
}
