import { A2uiRendererService, SurfaceComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { WRAPPED_SURFACE_ID, type A2uiMessage } from '@wrapanything/core';

/**
 * Feeds A2UI messages to the renderer and shows the resulting surface. The same
 * component renders a freshly generated Wrapped and a stored one (/w/:slug).
 */
@Component({
  selector: 'wa-wrapped-surface',
  imports: [SurfaceComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ready()) {
      <a2ui-v09-surface [surfaceId]="surfaceId" />
    }
  `,
  host: { style: 'display: block' },
})
export class WrappedSurface {
  readonly messages = input.required<A2uiMessage[]>();

  protected readonly surfaceId = WRAPPED_SURFACE_ID;
  protected readonly ready = signal(false);
  private readonly renderer = inject(A2uiRendererService);

  constructor() {
    effect(() => {
      const messages = this.messages();
      this.ready.set(false);
      this.clear();
      this.renderer.processMessages(messages);
      this.ready.set(true);
    });
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  private clear(): void {
    if (this.renderer.surfaceGroup.getSurface(this.surfaceId)) {
      this.renderer.surfaceGroup.deleteSurface(this.surfaceId);
    }
  }
}
