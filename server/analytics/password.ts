import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });
}
const hashPattern = /^scrypt-v1:([\da-f]{32}):([\da-f]{128})$/;

export function validPasswordHash(hash: string) {
  return hashPattern.test(hash);
}

export async function createPasswordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt);
  return `scrypt-v1:${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded: string) {
  const parts = hashPattern.exec(encoded);
  if (!parts || Buffer.byteLength(password) > 256) return false;
  const calculated = await derive(password, parts[1]);
  return timingSafeEqual(calculated, Buffer.from(parts[2], 'hex'));
}
