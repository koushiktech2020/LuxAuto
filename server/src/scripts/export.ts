/*
 * Exports the database to files, one per collection.
 *
 *   npm run db:export
 *   npm run db:export -- --format csv --collections cars,orders --out ./backup
 *
 * Options:
 *   --out <dir>          where to write (default: exports/<timestamp>)
 *   --format <f>         json (default), ndjson or csv
 *   --collections <a,b>  only these collections (default: all)
 *   --include-sensitive  also export password hashes and refresh tokens (off by default)
 *
 * json and ndjson are MongoDB Extended JSON, so `mongoimport` can load them back unchanged.
 * csv is meant for spreadsheets: ids become plain `id` columns, dates are ISO strings.
 */

import { createWriteStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { csvLine } from '../common/csv';
import { SERVER_ROOT } from '../config/paths';
import { connectDb, disconnectDb } from '../db/connection';
import '../db/register-models';

const FORMATS = ['json', 'ndjson', 'csv'] as const;
type Format = (typeof FORMATS)[number];

const { EJSON } = mongoose.mongo.BSON;

/** Collections never exported unless --include-sensitive is given. */
const SENSITIVE_COLLECTIONS = new Set(['refreshtokens']);
/** Fields removed from every document unless --include-sensitive is given. */
const SENSITIVE_FIELDS = ['passwordHash'];

type Doc = Record<string, unknown>;

const timestamp = () =>
  new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');

/** A document as a flat row of text-friendly values: `_id` becomes `id`, objects become JSON. */
function toRow(doc: Doc): Doc {
  const row: Doc = {};
  for (const [key, value] of Object.entries(doc)) {
    if (key === '__v') {
      continue; // Mongoose bookkeeping, not data
    }
    const name = key === '_id' ? 'id' : key;
    row[name] =
      value !== null && typeof value === 'object' && !(value instanceof Date)
        ? typeof (value as { toHexString?: unknown }).toHexString === 'function'
          ? String(value) // ObjectId
          : JSON.stringify(value)
        : value;
  }
  return row;
}

async function* documents(name: string, includeSensitive: boolean): AsyncGenerator<Doc> {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Not connected to MongoDB');
  }
  const projection = includeSensitive
    ? undefined
    : Object.fromEntries(SENSITIVE_FIELDS.map((field) => [field, 0]));
  for await (const doc of db.collection<Doc>(name).find({}, { projection })) {
    yield doc;
  }
}

async function* serialize(
  format: Format,
  name: string,
  includeSensitive: boolean,
): AsyncGenerator<string> {
  if (format === 'csv') {
    // CSV needs its header up front, so one pass finds every column and a second writes rows.
    const columns = new Set<string>(['id']);
    for await (const doc of documents(name, includeSensitive)) {
      Object.keys(toRow(doc)).forEach((key) => columns.add(key));
    }
    const header = [...columns];
    yield `${csvLine(header)}\r\n`;
    for await (const doc of documents(name, includeSensitive)) {
      const row = toRow(doc);
      yield `${csvLine(header.map((column) => row[column]))}\r\n`;
    }
    return;
  }

  let first = true;
  if (format === 'json') {
    yield '[\n';
  }
  for await (const doc of documents(name, includeSensitive)) {
    const text = EJSON.stringify(doc, { relaxed: true });
    if (format === 'ndjson') {
      yield `${text}\n`;
    } else {
      yield `${first ? '' : ',\n'}${text}`;
      first = false;
    }
  }
  if (format === 'json') {
    yield '\n]\n';
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      out: { type: 'string' },
      format: { type: 'string', default: 'json' },
      collections: { type: 'string' },
      'include-sensitive': { type: 'boolean', default: false },
    },
  });

  const format = values.format as Format;
  if (!FORMATS.includes(format)) {
    throw new Error(`--format must be one of: ${FORMATS.join(', ')}`);
  }
  const includeSensitive = values['include-sensitive'];
  // A path typed by the user is relative to where they typed it (npm records that in INIT_CWD);
  // the default lives in server/exports regardless of where the command was run from.
  const typedFrom = process.env['INIT_CWD'] ?? process.cwd();
  const outDir = values.out
    ? resolve(typedFrom, values.out)
    : join(SERVER_ROOT, 'exports', timestamp());

  await connectDb();
  try {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('Not connected to MongoDB');
    }

    const available = (await db.listCollections().toArray())
      .map((collection) => collection.name)
      .filter((name) => !name.startsWith('system.'))
      .sort();

    const requested = values.collections
      ?.split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    const unknown = requested?.filter((name) => !available.includes(name)) ?? [];
    if (unknown.length > 0) {
      throw new Error(
        `Unknown collection(s): ${unknown.join(', ')}. Available: ${available.join(', ')}`,
      );
    }

    const selected = (requested ?? available).filter(
      (name) =>
        includeSensitive || requested?.includes(name) === false || !SENSITIVE_COLLECTIONS.has(name),
    );

    await mkdir(outDir, { recursive: true });
    const counts: Record<string, number> = {};

    for (const name of selected) {
      const file = join(outDir, `${name}.${format}`);
      await pipeline(
        Readable.from(serialize(format, name, includeSensitive), { objectMode: false }),
        createWriteStream(file, { encoding: 'utf8' }),
      );
      counts[name] = await db.collection(name).countDocuments();
      console.log(`  ${name.padEnd(18)} ${String(counts[name]).padStart(6)} documents -> ${file}`);
    }

    await writeFile(
      join(outDir, 'manifest.json'),
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          database: db.databaseName,
          format,
          includeSensitive,
          collections: counts,
        },
        null,
        2,
      ),
    );
    console.log(`Exported ${selected.length} collection(s) to ${outDir}`);
  } finally {
    await disconnectDb();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
