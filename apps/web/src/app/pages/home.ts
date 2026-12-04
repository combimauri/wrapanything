import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { form, FormField, pattern, required, submit } from '@angular/forms/signals';
import { WrappedSurface } from '../a2ui/wrapped-surface';
import { I18n } from '../i18n';
import { NanoPlanner } from '../planner/nano-planner';
import { WrappedGenerator } from '../planner/wrapped-generator';

const EXAMPLES = ['github.com/torvalds', 'letterboxd.com/davidehrlich', 'youtube.com/@Fireship', 'simonwillison.net'];

@Component({
  selector: 'wa-home',
  imports: [FormField, WrappedSurface],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (generator.result(); as wrap) {
      <section class="result">
        <wa-wrapped-surface [messages]="wrap.messages" />
        <p class="planner">{{ plannerLabel() }}</p>
        <div class="actions">
          <button type="button" class="primary" (click)="share()">{{ shareLabel() }}</button>
          <button type="button" (click)="generator.reset()">{{ t().again }}</button>
        </div>
      </section>
    } @else {
      <section class="hero">
        <h1>{{ t().tagline }}</h1>
        <p class="lead">{{ t().lead }}</p>

        <form (submit)="$event.preventDefault(); create()">
          <label class="visually-hidden" for="url">URL</label>
          <input
            id="url"
            type="text"
            inputmode="url"
            autocomplete="url"
            [placeholder]="t().placeholder"
            [formField]="linkForm.url"
          />
          <button type="submit" class="primary" [disabled]="busy()">{{ busy() ? status() : t().create }}</button>
        </form>
        @if (linkForm.url().touched() && linkForm.url().invalid()) {
          <p class="error" role="alert">{{ t().invalidUrl }}</p>
        }
        @if (generator.phase() === 'error') {
          <p class="error" role="alert">{{ t().error }} {{ generator.error() }}</p>
        }

        <p class="examples">
          {{ t().examples }}
          @for (ex of examples; track ex) {
            <button type="button" class="chip" (click)="model.set({ url: ex }); create()">{{ ex }}</button>
          }
        </p>

        <aside class="local-ai" [attr.data-state]="nano.availability()">
          <strong>{{ t().localAi }}</strong>
          @switch (nano.availability()) {
            @case ('available') { <span>{{ t().localAiAvailable }}</span> }
            @case ('unavailable') { <span>{{ t().localAiUnavailable }}</span> }
            @default {
              <span>{{ t().localAiDownloadable }}</span>
              <button type="button" class="chip" (click)="enableLocalAi()">{{ t().localAiEnable }}</button>
            }
          }
        </aside>
      </section>
    }
  `,
  styles: `
    :host { display: block; padding: 1rem; }
    .hero { max-width: 40rem; margin: 10vh auto 0; display: grid; gap: 1rem; }
    h1 { font-family: var(--font-display); font-size: clamp(2.4rem, 8vw, 4.5rem); line-height: 0.95; margin: 0; letter-spacing: -0.03em; }
    .lead { font-size: 1.1rem; opacity: 0.85; margin: 0; }
    form { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    input { flex: 1 1 16rem; min-width: 0; }
    .examples { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; opacity: 0.85; margin: 0; }
    .error { color: var(--danger); margin: 0; }
    .local-ai { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; font-size: 0.85rem; padding: 0.75rem 1rem; border-radius: 1rem; background: var(--surface); }
    .result { display: grid; gap: 0.75rem; justify-items: center; }
    .result wa-wrapped-surface { width: 100%; }
    .planner { margin: 0; font-size: 0.8rem; opacity: 0.7; }
    .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; }
  `,
})
export class Home {
  protected readonly i18n = inject(I18n);
  protected readonly generator = inject(WrappedGenerator);
  protected readonly nano = inject(NanoPlanner);
  protected readonly t = this.i18n.t;
  protected readonly examples = EXAMPLES;

  protected readonly model = signal({ url: '' });
  protected readonly linkForm = form(this.model, (p) => {
    required(p.url);
    pattern(p.url, /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i);
  });

  protected readonly busy = computed(() => ['reading', 'thinking'].includes(this.generator.phase()));
  protected readonly status = computed(() => {
    const progress = this.nano.downloadProgress();
    if (progress != null) return this.t().downloading(progress);
    return this.generator.phase() === 'reading' ? this.t().reading : this.t().thinking;
  });
  protected readonly plannerLabel = computed(() => {
    const planner = this.generator.result()?.planner ?? 'fallback';
    const labels = this.t().plannedBy;
    return planner === 'nano' ? labels.nano : planner === 'fallback' ? labels.fallback : labels.server(planner);
  });
  protected readonly shareLabel = signal('');

  constructor() {
    effect(() => {
      this.shareLabel.set(this.t().share);
      void this.nano.refresh(this.i18n.locale());
    });
  }

  protected create(): void {
    void submit(this.linkForm, async () => {
      await this.generator.generate(this.model().url, this.i18n.locale());
    });
  }

  protected async enableLocalAi(): Promise<void> {
    (await this.nano.createSession(this.i18n.locale()))?.destroy();
  }

  protected async share(): Promise<void> {
    const wrap = this.generator.result();
    if (!wrap) return;
    const link = await this.generator.share(wrap);
    try {
      await navigator.clipboard.writeText(link);
      this.shareLabel.set(this.t().shared);
    } catch {
      this.shareLabel.set(link);
    }
  }
}
