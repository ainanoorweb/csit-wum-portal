import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { setupDb, IDS } from './helpers.ts';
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

  const call = async (sql: string, args: unknown[], role = 'anon', sub = '') => {
    await c.query('begin');
    try {
      await c.query(`set local role ${role}`);
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub })]);
      return (await c.query(sql, args)).rows[0]?.v;
    } finally { await c.query('commit'); }
  };
  const failed = (e: string) => call('select public.login_failed($1) v', [e]);
  const locked = (e: string) => call('select public.login_locked_seconds($1) v', [e]);

  it('locks after 5 failed tries (limits are fixed, not chosen by the caller)', async () => {
    for (let i = 1; i <= 4; i++) expect(await failed('S@Test')).toBe(0);
    expect(await failed('s@test')).toBeGreaterThan(800); // about 15 minutes
    expect(await locked('s@test')).toBeLessThanOrEqual(900);
    await expect(c.query(`select public.login_failed('s@test', 1, 99999)`)).rejects.toThrow(/does not exist/);
  });

  it('a signed-in user clears only their own lock', async () => {
    for (let i = 0; i < 5; i++) await failed('t1@test');
    await call('select public.login_succeeded() v', [], 'authenticated', IDS.student); // student is s@test
    expect(await locked('t1@test')).toBeGreaterThan(0);   // someone else's lock stays
    expect(await locked('s@test')).toBe(0);               // own lock cleared
  });

  it('signed-out visitors cannot clear locks', async () => {
    await c.query('set role anon');
    await expect(c.query(`select public.login_succeeded()`)).rejects.toThrow(/permission denied/);
    await c.query('reset role');
  });

  it('an expired lock starts counting from 1 again', async () => {
    const email = 'again@example.edu';
    for (let i = 0; i < 5; i++) await failed(email);
    await c.query(`update app.login_attempts set locked_until = now() - interval '1 second' where email = $1`, [email]);
    expect(await locked(email)).toBe(0);
    expect(await failed(email)).toBe(0);
    expect((await c.query(`select failed from app.login_attempts where email = $1`, [email])).rows[0].failed).toBe(1);
  });
});

describe('no public sign-up (database)', () => {
  let c: pg.Client;
  beforeAll(async () => { c = await setupDb(); }, 60000);
  afterAll(async () => { await c?.end(); });
  it('refuses a login user the admin did not create', async () => {
    await expect(c.query(`insert into auth.users (email) values ('stranger@example.edu')`)).rejects.toThrow(/Sign-up is closed/);
    await expect(c.query(`insert into auth.users (email, raw_app_meta_data) values ('x@example.edu', '{"portal_invited": "yes"}')`)).rejects.toThrow(/Sign-up is closed/);
  });
  it('accepts one the admin created', async () => {
    const r = await c.query(`insert into auth.users (email, raw_app_meta_data) values ('invited@example.edu', '{"portal_invited": true}') returning id`);
    expect(r.rowCount).toBe(1);
  });
});
