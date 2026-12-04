import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { A2uiMessage, Locale, SourceDigest, WrappedPlan } from '@wrapanything/core';
import { firstValueFrom } from 'rxjs';

export interface StoredWrap {
  slug: string;
  url: string;
  site: string;
  title: string;
  year: number;
  locale: Locale;
  planner: string;
  messages: A2uiMessage[];
}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  digest(url: string, locale: Locale): Promise<SourceDigest> {
    return firstValueFrom(this.http.post<SourceDigest>('/api/digest', { url, locale }));
  }

  plan(url: string, locale: Locale): Promise<{ plan: WrappedPlan; planner: string }> {
    return firstValueFrom(this.http.post<{ plan: WrappedPlan; planner: string }>('/api/plan', { url, locale }));
  }

  createWrap(body: { url: string; locale: Locale; plan: WrappedPlan; planner: string }) {
    return firstValueFrom(this.http.post<{ slug: string; deleteToken: string }>('/api/wraps', body));
  }

  wrapUrl(slug: string): string {
    return `/api/wraps/${encodeURIComponent(slug)}`;
  }
}
