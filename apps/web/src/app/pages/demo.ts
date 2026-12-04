import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { buildFallbackPlan, compileWrapped } from '@wrapanything/core';
import { WrapPlayer } from '../a2ui/wrap-player';
import { demoDigest } from '../demo/fixtures';
import { I18n } from '../i18n';

/** /demo and /demo/cine — sample Wrapped built from fictional data, entirely client side. */
@Component({
  selector: 'wa-demo',
  imports: [WrapPlayer, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="tabs">
      <a routerLink="/demo" [class.on]="which() === 'dev'">💻 Dev</a>
      <a routerLink="/demo/cine" [class.on]="which() === 'cine'">🎬 {{ i18n.locale() === 'es' ? 'Cine' : 'Film' }}</a>
    </nav>
    @for (m of [messages()]; track which() + i18n.locale()) {
      <wa-wrap-player [messages]="m" [heading]="t().startTitle('Lu Pixel')" />
    }
    <p class="cta"><a class="btn primary" routerLink="/">✨ {{ t().create }}</a></p>
  `,
  styles: `
    :host { display: grid; gap: 1rem; padding: 0 1rem 2rem; }
    .tabs { display: flex; gap: 0.5rem; justify-content: center; }
    .tabs a { padding: 0.4rem 1rem; border-radius: 999px; border: 2.5px solid var(--night); font-weight: 800; color: var(--night); text-decoration: none; background: #fff; }
    .tabs a.on { background: var(--c-sun); box-shadow: 3px 3px 0 var(--night); }
    .cta { text-align: center; margin: 0; }
  `,
})
export class Demo {
  readonly kind = input<string>();
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly which = computed(() => (this.kind() === 'cine' ? 'cine' : 'dev'));
  protected readonly messages = computed(() => {
    const locale = this.i18n.locale();
    const digest = demoDigest(this.which(), locale, new Date().getFullYear());
    return compileWrapped(digest, buildFallbackPlan(digest, locale), locale);
  });
}
