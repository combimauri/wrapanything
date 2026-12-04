import type { Locale, SourceDigest } from '@wrapanything/core';

export interface AdapterContext {
  url: URL;
  year: number;
  locale: Locale;
}

/**
 * A source adapter turns a link into a SourceDigest. Specific adapters (GitHub,
 * Letterboxd…) read structured data and produce exact numbers; the generic one
 * scrapes whatever page it gets.
 */
export interface SourceAdapter {
  readonly id: string;
  /** Cheap, synchronous check on the URL alone. */
  matches(url: URL): boolean;
  digest(ctx: AdapterContext): Promise<SourceDigest>;
}

export class AdapterNotApplicableError extends Error {
  constructor(message = 'Adapter does not apply to this URL') {
    super(message);
    this.name = 'AdapterNotApplicableError';
  }
}
