import { provideA2UI, provideMarkdownRenderer } from '@a2ui/angular';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { createWrappedCatalog } from './a2ui/catalog';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
    // A2UI v1.0 renderer with the Wrapped catalog (basic catalog + story components).
    // Native Angular components (no shadow DOM) so stories can be exported to PNG.
    provideA2UI({ catalogs: [createWrappedCatalog()], useUniversalComponents: false }),
    provideMarkdownRenderer(),
  ],
};
