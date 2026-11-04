import { Routes } from '@angular/router';
import { authGuard, guestGuard, moduleGuard } from '@app/core/auth/auth.guard';
import { Shell } from '@app/layout/shell/shell';

const TITLE_SUFFIX = 'LuxAuto';
const title = (label: string) => `${label} | ${TITLE_SUFFIX}`;

export const routes: Routes = [
  {
    // Layout route: every admin page renders inside the sidebar + header shell.
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        canActivate: [moduleGuard('dashboard')],
        title: title('Dashboard'),
        loadComponent: () => import('@app/features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'car-management',
        canActivate: [moduleGuard('cars')],
        title: title('Car Management'),
        loadComponent: () => import('@app/features/cars/cars').then((m) => m.Cars),
      },
      {
        path: 'orders-sales',
        canActivate: [moduleGuard('orders')],
        title: title('Orders & Sales'),
        loadComponent: () => import('@app/features/orders/orders').then((m) => m.Orders),
      },
      {
        path: 'user-management',
        canActivate: [moduleGuard('users')],
        title: title('User Management'),
        loadComponent: () => import('@app/features/users/users').then((m) => m.Users),
      },
      {
        path: 'transactions',
        canActivate: [moduleGuard('transactions')],
        title: title('Transactions'),
        loadComponent: () =>
          import('@app/features/transactions/transactions').then((m) => m.Transactions),
      },
      {
        path: 'content',
        canActivate: [moduleGuard('content')],
        title: title('Content'),
        loadComponent: () => import('@app/features/content/content').then((m) => m.Content),
      },
      {
        path: 'crm',
        canActivate: [moduleGuard('crm')],
        title: title('CRM'),
        loadComponent: () => import('@app/features/crm/crm').then((m) => m.Crm),
      },
      {
        path: 'settings',
        title: title('Settings'),
        loadComponent: () => import('@app/features/settings/settings').then((m) => m.Settings),
      },
      {
        path: 'reports',
        canActivate: [moduleGuard('reports')],
        title: title('Reports'),
        loadComponent: () => import('@app/features/reports/reports').then((m) => m.Reports),
      },
      {
        path: 'support',
        canActivate: [moduleGuard('support')],
        title: title('Support'),
        loadComponent: () => import('@app/features/support/support').then((m) => m.Support),
      },
      {
        path: 'roles',
        canActivate: [moduleGuard('settings')],
        title: title('Roles'),
        loadComponent: () => import('@app/features/roles/roles').then((m) => m.Roles),
      },
    ],
  },
  {
    path: 'login',
    title: title('Sign in'),
    canActivate: [guestGuard],
    loadComponent: () => import('@app/features/login/login').then((m) => m.Login),
  },
  {
    path: 'signed-out',
    title: title('Signed out'),
    loadComponent: () => import('@app/features/signed-out/signed-out').then((m) => m.SignedOut),
  },
  { path: '**', redirectTo: 'dashboard' },
];
