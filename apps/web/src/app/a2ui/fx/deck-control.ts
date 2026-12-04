import { Injectable, inject, signal } from '@angular/core';
import { Soundtrack, type Sfx } from '../../audio/soundtrack';

/**
 * Provided by StoryDeck to the stories it hosts. Interactive stories hold the autoplay
 * until the person plays with them, then call `done()`.
 */
@Injectable()
export class DeckControl {
  private readonly soundtrack = inject(Soundtrack);
  /** True while the current story waits for an interaction. */
  readonly waiting = signal(false);
  /** Bumped by `done()`; the deck restarts the countdown to the next story. */
  readonly doneAt = signal(0);

  /** Bumped by stories that want the deck to export the current story (e.g. the summary card). */
  readonly exportRequest = signal(0);

  requestExport(): void {
    this.exportRequest.update((n) => n + 1);
  }

  done(): void {
    this.waiting.set(false);
    this.doneAt.set(Date.now());
  }

  sfx(kind: Sfx): void {
    this.soundtrack.sfx(kind);
  }
}
