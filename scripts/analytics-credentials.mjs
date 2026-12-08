import { randomBytes } from 'node:crypto';
import { createPasswordHash } from '../server/analytics/password.ts';

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  process.stderr.write('Run this command in a private interactive terminal.\n');
  process.exitCode = 1;
} else {
  const password = randomBytes(24).toString('base64url');
  const hash = await createPasswordHash(password);
  process.stdout.write(
    `Save the generated password in your password manager.\nAdmin password: ${password}\n\n` +
      `ANALYTICS_ADMIN_PASSWORD_HASH=${hash}\n` +
      `ANALYTICS_SESSION_SECRET=${randomBytes(32).toString('hex')}\n`
  );
}
