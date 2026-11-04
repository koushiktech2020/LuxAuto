import { resolve } from 'node:path';

/**
 * The `server/` folder, found from this file rather than from where the command was typed.
 * `npm --prefix server run ...` and friends do not agree on the working directory, so nothing
 * that reads `.env` or writes data files may depend on it.
 */
export const SERVER_ROOT = resolve(__dirname, '..', '..');
