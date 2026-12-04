import { Route } from '@angular/router';

export const appRoutes: Route[] = [
  { path: '', loadComponent: () => import('./pages/home').then((m) => m.Home) },
  { path: 'w/:slug', loadComponent: () => import('./pages/shared-wrap').then((m) => m.SharedWrap) },
  { path: '**', redirectTo: '' },
];
