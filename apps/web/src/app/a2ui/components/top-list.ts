import { CatalogComponent } from '@a2ui/angular';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import type { RankingItem } from '@wrapanything/core';
import type { TopListApi } from '../catalog';

@Component({
  selector: 'wa-top-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'wa-story' },
  template: `
    <h2 class="wa-title">{{ props().title?.value() }}</h2>
    <ol>
      @for (item of items(); track $index; let i = $index) {
        <li [style.animation-delay.ms]="i * 120">
          <span class="rank">{{ i + 1 }}</span>
          @if (item.imageUrl) {
            <img [src]="item.imageUrl" alt="" referrerpolicy="no-referrer" />
          }
          <span class="text">
            <strong>{{ item.label }}</strong>
            @if (item.sub) {
              <small>{{ item.sub }}</small>
            }
          </span>
          @if (item.value !== undefined) {
            <span class="value">{{ item.value }} {{ props().unit?.value() }}</span>
          }
        </li>
      }
    </ol>
    @if (props().body?.value(); as body) {
      <p class="wa-body">{{ body }}</p>
    }
  `,
  styles: `
    ol { list-style: none; margin: 1.25rem 0; padding: 0; display: grid; gap: 0.6rem; }
    li {
      display: flex; align-items: center; gap: 0.75rem;
      padding: 0.6rem 0.75rem; border-radius: 0.9rem;
      background: color-mix(in srgb, var(--fg) 9%, transparent);
      animation: slide 500ms both cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    li:first-child { background: var(--accent-2); color: var(--bg); }
    .rank { font-family: var(--font-display); font-weight: 800; font-size: 1.6rem; width: 1.6rem; text-align: center; }
    img { width: 2.6rem; height: 2.6rem; border-radius: 0.5rem; object-fit: cover; }
    .text { display: grid; min-width: 0; flex: 1; }
    strong, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    small { opacity: 0.75; }
    .value { font-size: 0.8rem; font-weight: 700; white-space: nowrap; }
    @keyframes slide { from { opacity: 0; transform: translateX(-16px); } }
  `,
})
export class TopList extends CatalogComponent<typeof TopListApi> {
  protected readonly items = computed(() => ((this.props().items?.value() as RankingItem[] | undefined) ?? []).slice(0, 5));
}
