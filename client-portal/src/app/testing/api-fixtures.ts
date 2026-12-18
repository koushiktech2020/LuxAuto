import { HttpTestingController } from '@angular/common/http/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { successBody } from '@app/testing/auth-fixtures';

/** A list response the way the API sends it: the rows in `data`, the paging in `meta`. */
export function pagedBody(items: object[], total = items.length, page = 1, limit = 8) {
  return successBody(items, 'Fetched successfully', {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}

/** Four statistic cards, as `GET /<module>/stats` returns them. */
export function statsBody(ids = ['one', 'two', 'three', 'four']) {
  return successBody(
    ids.map((id, i) => ({
      id,
      title: id,
      value: 10 - i,
      format: 'number',
      change: 5,
      icon: 'car',
      trend: [1, 2, 3, 4, 5, 6, 7, 8],
    })),
  );
}

/**
 * Lets effects run and resources start their requests. `whenStable()` is no use here: the HTTP
 * client counts an unanswered request as pending work, so it would wait for a reply that only
 * the test can send.
 */
export async function settle(harness: RouterTestingHarness): Promise<void> {
  for (let i = 0; i < 4; i++) {
    harness.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  harness.detectChanges();
}

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * `ctrl.verify()` for a test that opens a page inside the shell: the header always asks for the
 * bell's notifications, which those tests are not about, so they are answered first.
 */
export function verifyNoPending(ctrl: HttpTestingController): void {
  ctrl
    .match((r) => r.url === '/api/v1/notifications' && r.method === 'GET')
    .forEach((r) => r.flush(successBody([], 'OK', { unread: 0 })));
  ctrl.verify();
}
