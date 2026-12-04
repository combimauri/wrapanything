import { Route } from '@angular/router';

export const appRoutes: Route[] = [
  { path: '', loadComponent: () => import('./pages/home').then((m) => m.Home) },
  { path: 'demo', loadComponent: () => import('./pages/demo').then((m) => m.Demo) },
  { path: 'demo/:kind', loadComponent: () => import('./pages/demo').then((m) => m.Demo) },
  { path: 'w/:slug', loadComponent: () => import('./pages/shared-wrap').then((m) => m.SharedWrap) },
  { path: '**', redirectTo: '' },
];
