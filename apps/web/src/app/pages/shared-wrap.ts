import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WrapPlayer } from '../a2ui/wrap-player';
import { Api, type StoredWrap } from '../data/api';
import { I18n } from '../i18n';

/** /w/:slug — replays the A2UI messages stored on the server. */
@Component({
  selector: 'wa-shared-wrap',
  imports: [WrapPlayer, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (wrap.hasValue()) {
      <wa-wrap-player [messages]="wrap.value().messages" [heading]="t().startTitle(wrap.value().title)" />
    } @else if (wrap.error()) {
      <p class="error">{{ t().notFound }}</p>
    }
    <p class="cta"><a class="btn primary" routerLink="/">✨ {{ t().create }}</a></p>
  `,
  styles: `
    :host { display: grid; gap: 1rem; padding: 0 1rem 2rem; }
    .error, .cta { text-align: center; margin: 0; }
  `,
})
export class SharedWrap {
  readonly slug = input.required<string>();
  private readonly api = inject(Api);
  protected readonly t = inject(I18n).t;
  protected readonly wrap = httpResource<StoredWrap>(() => this.api.wrapUrl(this.slug()));
}
