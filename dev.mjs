/*
 * Runs the API and the Angular client together: one terminal, one Ctrl+C to stop both.
 *
 *   npm run dev
 *
 * MongoDB is not started here; it must already be running (see MONGODB_URI in server/.env).
 */

import { spawn, spawnSync } from 'node:child_process';

const SERVICES = {
  server: { command: 'npm --prefix server run dev', color: 36 },
  client: { command: 'npm --prefix client-portal run start', color: 35 },
};

const children = [];
let stopping = false;

function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null || !child.pid) continue;
    if (process.platform === 'win32') {
      // npm starts the real process as a grandchild, so the whole tree has to go.
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 300);
}

function start(name) {
  const { command, color } = SERVICES[name];
  const tag = `\x1b[${color}m[${name}]\x1b[0m`;

  const child = spawn(command, {
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    // ng serve also reads PORT, which would make it collide with the API's own PORT.
    env: { ...process.env, PORT: undefined, FORCE_COLOR: '1' },
  });
  children.push(child);

  const pipe = (stream, target) => {
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) target.write(`${tag} ${line}\n`);
      }
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);

  child.on('exit', (code) => {
    if (stopping) return;
    console.error(`${tag} stopped (exit ${code}). Stopping the other one.`);
    stopAll(code ?? 1);
  });
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

Object.keys(SERVICES).forEach(start);
