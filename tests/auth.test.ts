import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { setupDb } from './helpers.ts';
import { canOpen, safeNext, areaOf } from '../lib/auth/roles.ts';
import { validateEmail, validateNewPassword, lockedMessage } from '../lib/auth/validate.ts';

describe('who can open which page', () => {
  it('each role only opens its own area', () => {
    expect(canOpen('/student/results', 'student')).toBe(true);
    expect(canOpen('/teacher', 'student')).toBe(false);
    expect(canOpen('/admin/import', 'teacher')).toBe(false);
    expect(canOpen('/admin', 'admin')).toBe(true);
    expect(canOpen('/student', null)).toBe(false);
    expect(canOpen('/login', null)).toBe(true);
    expect(areaOf('/studentx')).toBeNull();
  });
  it('redirects only to our own pages', () => {
    expect(safeNext('/student')).toBe('/student');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
  });
});

describe('form checks', () => {
  it('email', () => {
    expect(validateEmail('')).toMatch(/Enter/);
    expect(validateEmail('not-an-email')).toMatch(/valid/);
    expect(validateEmail('a@b.edu')).toBeNull();
  });
  it('new password', () => {
    expect(validateNewPassword('short1', 'short1')).toMatch(/8/);
    expect(validateNewPassword('longpassword', 'longpassword')).toMatch(/number/);
    expect(validateNewPassword('longpass1', 'longpass2')).toMatch(/match/);
    expect(validateNewPassword('longpass1', 'longpass1')).toBeNull();
  });
  it('lockout message', () => expect(lockedMessage(61)).toMatch(/2 minutes/));
});

describe('login lockout (database)', () => {
  let c: pg.Client;
  beforeAll(async () => { c = await setupDb(); }, 60000);
  afterAll(async () => { await c?.end(); });

  const call = async (fn: string, email: string) => {
    await c.query('set role service_role');
    try { return (await c.query(`select public.${fn}($1) v`, [email])).rows[0].v; }
    finally { await c.query('reset role'); }
  };

  it('locks after 5 failed tries and a success clears it', async () => {
    const email = 'Someone@Example.edu';
    for (let i = 1; i <= 4; i++) expect(await call('login_failed', email)).toBe(0);
    expect(await call('login_failed', email)).toBeGreaterThan(800); // about 15 minutes
    expect(await call('login_locked_seconds', 'someone@example.edu')).toBeGreaterThan(800);
    await call('login_succeeded', email);
    expect(await call('login_locked_seconds', email)).toBe(0);
  });

  it('an expired lock starts counting from 1 again', async () => {
    const email = 'again@example.edu';
    for (let i = 0; i < 5; i++) await call('login_failed', email);
    await c.query(`update app.login_attempts set locked_until = now() - interval '1 second' where email = $1`, [email]);
    expect(await call('login_locked_seconds', email)).toBe(0);
    expect(await call('login_failed', email)).toBe(0);
    expect((await c.query(`select failed from app.login_attempts where email = $1`, [email])).rows[0].failed).toBe(1);
  });

  it('signed-in users and visitors cannot call the lockout functions', async () => {
    for (const role of ['authenticated', 'anon']) {
      await c.query(`set role ${role}`);
      await expect(c.query(`select public.login_succeeded('x@example.edu')`)).rejects.toThrow(/permission denied/);
      await c.query('reset role');
    }
  });
});
