import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse } from '@app/core/api/api-response';
import { ALL_NAV } from '@app/core/data/navigation';
import { NavItem } from '@app/core/models/dashboard.models';
import { IconName } from '@app/shared/icons/icons';

export interface SearchResult {
  kind: 'Page' | 'Car' | 'Order' | 'User' | 'Transaction' | 'Lead';
  title: string;
  subtitle: string;
  icon: IconName;
  path: string;
  /** Pre-fills the search box of the destination table. */
  query?: string;
}

/** A record the server found, before it is given an icon and a page to open. */
interface Hit {
  kind: Exclude<SearchResult['kind'], 'Page'>;
  id: string;
  title: string;
  subtitle: string;
  query: string;
}

/** The fewest characters the server searches for. */
export const MIN_SEARCH_LENGTH = 2;

const DESTINATION: Record<Hit['kind'], { icon: IconName; path: string }> = {
  Car: { icon: 'car', path: '/car-management' },
  Order: { icon: 'orders', path: '/orders-sales' },
  User: { icon: 'users', path: '/user-management' },
  Transaction: { icon: 'transactions', path: '/transactions' },
  Lead: { icon: 'crm', path: '/crm' },
};

/** Looks records up on the server, which only searches the areas the caller may view. */
@Injectable({ providedIn: 'root' })
export class GlobalSearchApi {
  private readonly http = inject(HttpClient);

  records(term: string): Observable<SearchResult[]> {
    return this.http
      .get<ApiResponse<Hit[]>>(`${API_BASE}/search`, { params: new HttpParams().set('q', term) })
      .pipe(
        map((response) =>
          (response.data ?? []).map(
            (hit): SearchResult => ({
              kind: hit.kind,
              title: hit.title,
              subtitle: hit.subtitle,
              query: hit.query,
              ...DESTINATION[hit.kind],
            }),
          ),
        ),
      );
  }
}

/** The pages whose name matches every word of the term, among those the caller may open. */
export function searchPages(
  term: string,
  canOpen: (item: NavItem) => boolean,
): SearchResult[] {
  const words = term.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }
  return ALL_NAV.filter(
    (item) => canOpen(item) && words.every((word) => item.label.toLowerCase().includes(word)),
  ).map(
    (item): SearchResult => ({
      kind: 'Page',
      title: item.label,
      subtitle: 'Go to page',
      icon: item.icon,
      path: `/${item.path}`,
    }),
  );
}
