import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';
import { deriveKey, openSecret, sealSecret } from '../src/crypto.js';
import { hostMatches, normalizeHost } from '../src/domain.js';

test('주소 정규화와 비교', () => {
  assert.equal(normalizeHost('Example.COM'), 'example.com');
  assert.equal(normalizeHost('https://www.example.com/login?x=1'), 'www.example.com');
  assert.ok(hostMatches('example.com', 'accounts.example.com'));
  assert.ok(!hostMatches('example.com', 'evil-example.com'));
  assert.ok(!hostMatches('example.com', 'example.com.evil.net'));
  assert.throws(() => normalizeHost('javascript:alert(1)'));
  assert.throws(() => normalizeHost(''));
});

test('잠금: 같은 PRF·salt·기기에서만 풀린다', () => {
  const prf = crypto.randomBytes(32);
  const salt = crypto.randomBytes(32).toString('base64url');
  const sealed = sealSecret('비밀', deriveKey(prf, salt), 'cred-A');
  assert.equal(openSecret(sealed, deriveKey(prf, salt), 'cred-A'), '비밀');
  assert.throws(() => openSecret(sealed, deriveKey(crypto.randomBytes(32), salt), 'cred-A'));
  assert.throws(() => openSecret(sealed, deriveKey(prf, salt), 'cred-B'));
  assert.throws(() => deriveKey(Buffer.alloc(8), salt));
});
