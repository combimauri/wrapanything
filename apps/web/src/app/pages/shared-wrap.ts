import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WrappedSurface } from '../a2ui/wrapped-surface';
import { Api, type StoredWrap } from '../data/api';
import { I18n } from '../i18n';

/** /w/:slug — replays the A2UI messages stored on the server. */
@Component({
  selector: 'wa-shared-wrap',
  imports: [WrappedSurface, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (wrap.hasValue()) {
      <wa-wrapped-surface [messages]="wrap.value().messages" />
    } @else if (wrap.error()) {
      <p class="error">{{ t().notFound }}</p>
    }
    <p class="cta"><a routerLink="/">{{ t().create }}</a></p>
  `,
  styles: `
    :host { display: grid; gap: 1rem; padding: 1rem; }
    .error, .cta { text-align: center; }
  `,
})
export class SharedWrap {
  readonly slug = input.required<string>();
  private readonly api = inject(Api);
  protected readonly t = inject(I18n).t;
  protected readonly wrap = httpResource<StoredWrap>(() => this.api.wrapUrl(this.slug()));
}
