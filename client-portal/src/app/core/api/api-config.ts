/**
 * Every API call goes to this same-origin path. In development `ng serve` forwards `/api` to the
 * server (see proxy.conf.json); in production the web server in front of both does the same.
 * Same origin means the refresh cookie needs no CORS or cross-site cookie settings.
 */
export const API_BASE = '/api/v1';
