import { randomBytes } from 'node:crypto';
import { readFile, writeFile, access, appendFile } from 'node:fs/promises';
const dir = 'apps/backend/packages/api';
try { await access(`${dir}/.env`); console.log('Existing API environment preserved.'); }
catch {
  const template = await readFile(`${dir}/.env.example`, 'utf8');
  await writeFile(`${dir}/.env`, template.replace('GENERATE_JWT_SECRET', randomBytes(32).toString('hex')).replace('GENERATE_COOKIE_SECRET', randomBytes(32).toString('hex')).replace('GENERATE_PAYMENT_SECRET', randomBytes(32).toString('hex')).replace('GENERATE_MFA_SECRET', randomBytes(32).toString('hex')).replace('GENERATE_DEMO_PASSWORD', randomBytes(20).toString('base64url')), { mode: 0o600, flag: 'wx' });
  console.log('Created local API environment with random secrets; values were not printed.');
}

const localConfig = await readFile(`${dir}/.env`, 'utf8');
if (!/^HALL_MFA_ENCRYPTION_KEY=/m.test(localConfig)) {
  await appendFile(`${dir}/.env`, `\nHALL_MFA_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}\n`);
  console.log('Added a local MFA encryption key; existing values were preserved.');
}

if (!/^HALL_PAYMENT_ENCRYPTION_KEY=/m.test(localConfig)) {
  await appendFile(`${dir}/.env`, `\nHALL_PAYMENT_ENCRYPTION_KEY=${randomBytes(32).toString("hex")}\n`);
  console.log("Added a local payment encryption key; no secret values printed.");
}
