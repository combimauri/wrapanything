import { provideA2UI, provideMarkdownRenderer } from '@a2ui/angular';
import { TestBed } from '@angular/core/testing';
import { buildFallbackPlan, compileWrapped, emptyDigest, WRAPPED_SURFACE_ID, type SourceDigest } from '@wrapanything/core';
import { createWrappedCatalog } from './catalog';
import { WrappedSurface } from './wrapped-surface';

/**
 * Contract test: whatever @wrapanything/core compiles must be accepted by the A2UI
 * processor with our catalog, and render a deck whose first story is the cover.
 */
const digest: SourceDigest = emptyDigest({
  url: 'https://letterboxd.com/someone/',
  kind: 'letterboxd',
  adapter: 'letterboxd',
  site: 'Letterboxd',
  subject: { name: 'someone' },
  year: 2026,
  confidence: 'partial',
  stats: [{ key: 'films', label: 'Películas', value: 42, unit: 'películas' }],
  rankings: [{ key: 'top_films', label: 'Top', unit: '★', items: [{ label: 'A', value: 5 }, { label: 'B', value: 4 }] }],
  timelines: [{ key: 'by_month', label: 'Por mes', points: [1, 2, 3, 4].map((value, i) => ({ label: `m${i}`, value })) }],
  highlights: [{ key: 'film_a', title: 'A', body: '2026 · 5★' }],
  facts: ['Uno', 'Dos'],
});

describe('Wrapped catalog', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideA2UI({ catalogs: [createWrappedCatalog()], useUniversalComponents: false }), provideMarkdownRenderer()],
    });
  });

  it('renders every compiled story type through A2UI', async () => {
    const messages = compileWrapped(digest, buildFallbackPlan(digest, 'es'), 'es');
    const fixture = TestBed.createComponent(WrappedSurface);
    fixture.componentRef.setInput('messages', messages);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('wa-story-deck')).toBeTruthy();
    expect(el.querySelectorAll('wa-story-deck .progress span').length).toBe(
      (messages[1]['updateComponents'] as { components: { id: string; children?: string[] }[] }).components.find(
        (c) => c.id === 'root',
      )?.children?.length,
    );
    expect(el.querySelector('wa-story-cover')?.textContent?.replace(/\s+/g, ' ')).toContain('Tu 2026 en Letterboxd');
  });

  it('exposes the surface id the compiler targets', () => {
    expect(WRAPPED_SURFACE_ID).toBe('wrapped');
  });
});
