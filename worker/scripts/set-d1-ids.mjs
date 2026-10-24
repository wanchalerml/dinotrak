// CI only (needs CLOUDFLARE_API_TOKEN): make every D1 database named in wrangler.toml if it does not exist yet, and write its
// real id into the runner's copy of wrangler.toml (the repo keeps placeholder ids). Usage: node scripts/set-d1-ids.mjs [other wrangler.toml]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const toml = process.argv[2] ? join(root, process.argv[2]) : join(root, 'wrangler.toml');
const wr = (...a) => execFileSync('npx', ['wrangler', ...a], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const list = () => JSON.parse(wr('d1', 'list', '--json'));

let text = readFileSync(toml, 'utf8');
const names = [...text.matchAll(/^database_name = "([\w-]+)"$/gm)].map((m) => m[1]);
let dbs = list();
for (const name of names) {
  if (!dbs.find((d) => d.name === name)) {
    console.log(`creating D1 ${name}`);
    wr('d1', 'create', name, '--location', 'apac');
    dbs = list();
  }
  const id = dbs.find((d) => d.name === name).uuid;
  const rx = new RegExp(`(database_name = "${name}"\\r?\\ndatabase_id = )"[0-9a-f-]+"`);
  if (!rx.test(text)) throw new Error(`wrangler.toml: database_id must be the line right after database_name = "${name}"`);
  text = text.replace(rx, `$1"${id}"`);
  console.log(`D1 ${name} = ${id}`);
}
writeFileSync(toml, text);
