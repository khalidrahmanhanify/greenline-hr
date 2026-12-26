// Creates server/.env on the first "npm run setup".
// The demo password is defined once, in db/install.sql; it is copied from there
// so that the database and the API can never disagree about it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const server = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(server, '.env');

if (fs.existsSync(target)) {
  console.log('server/.env is already there, left as it is.');
  process.exit(0);
}

const install = fs.readFileSync(path.join(server, '..', 'db', 'install.sql'), 'utf8');
const found = install.match(/^\s*DEFINE\s+demo_password\s*=\s*(.+?)\s*$/im);
if (!found) {
  console.error('db/install.sql has no "DEFINE demo_password = ..." line. Add one, or fill DEMO_PASSWORD in server/.env by hand.');
}
const bare = found ? found[1].replace(/^["']|["']$/g, '') : '';

const example = fs.readFileSync(path.join(server, '.env.example'), 'utf8');
fs.writeFileSync(target, example
  .replace(/^# Settings of the API\..*\r?\n\r?\n/, '')
  .replace(/^DEMO_PASSWORD=.*$/m, () => `DEMO_PASSWORD="${bare}"`));
console.log('server/.env created' + (found ? ', with the demo password of db/install.sql.' : '.'));
