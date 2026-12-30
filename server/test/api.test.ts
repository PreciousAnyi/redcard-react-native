import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';

import { LIVE_EXAM } from '../../shared/seed.ts';
import { createApp } from '../src/app.ts';
import { openDb, type Db } from '../src/db.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Made up for each run.
const PASSWORD = `test-${randomBytes(6).toString('hex')}1`;
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

let db: Db;
let now = Date.now();
let sender = 0;
const start = (demo: boolean) => createApp(db, { secret: 'only-used-in-tests-only-used-in-tests', demo, proxies: 1, now: () => now });
let server: ReturnType<typeof start>;
before(async () => { db = await openDb(process.env.TEST_DATABASE_URL); server = start(true); await server.prepare(); });
after(() => db.close());

type Answer = { status: number; body: any };
async function call(method: string, path: string, body?: unknown, token?: string, from = `10.0.0.${(sender += 1) % 250}`, to = server): Promise<Answer> {
  const response = await to.app.request(`/api${path}`, { method, headers: { 'x-forwarded-for': from, ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) }, ...(body !== undefined && { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}
const demo = async (role: string) => (await call('POST', '/demo', { role })).body;
const become = async (token: string, role: string) => (await call('POST', '/demo/switch', { role }, token)).body.access as string;
const signatures = [['invigilator', 'i1'], ['chief', 'i3'], ['officer', 'i4']].map(([as, userId]) => ({ as, userId, path: 'M42 82 L74.5 66 L98 72 M110 40.2 L120 90 L160 71' }));
const card = (studentId: string, offenceId: string, more = {}) => ({ examId: LIVE_EXAM, studentId, offenceId, signatures, ...more });

test('a demo opens a private school', async () => {
  const one = await demo('invigilator');
  const two = await demo('admin');
  assert.equal(one.state.me, 'i1');
  assert.equal((await call('POST', '/cards', card('s2', 'o2'), one.access)).status, 201);
  const other = await call('GET', '/state', undefined, two.access);
  assert.ok(!other.body.data.cards.some((item: any) => item.studentId === 's2'), 'the other visitor sees nothing of it');
});

test('from a card to an appeal to a decision, across three roles', async () => {
  const { access: staff } = await demo('invigilator');
  const issued = await call('POST', '/cards', card('s1', 'o4', { note: 'Phone on the desk', photo: PIXEL }), staff);
  assert.equal(issued.status, 201);
  const { cardId } = issued.body;
  const student = await become(staff, 'student');
  assert.deepEqual((await call('GET', '/students/s1/points', undefined, student)).body, { studentId: 's1', points: 17, standing: 'yellow' });
  const mine = (await call('GET', `/cards/${cardId}`, undefined, student)).body;
  assert.ok(mine.signatures.length === 3 && mine.signatures.every((item: any) => item.path === ''));
  assert.equal((await call('POST', `/cards/${cardId}/appeal`, { reason: 'It was my calculator, not a phone.' }, student)).status, 200);
  assert.equal((await call('POST', `/cards/${cardId}/decision`, { accept: true, note: 'Checked the photo' }, student)).status, 403);
  const office = await become(staff, 'admin');
  assert.equal((await call('POST', `/cards/${cardId}/decision`, { accept: true, note: 'Checked the photo' }, office)).status, 200);
  assert.equal((await call('GET', '/students/s1/points', undefined, student)).body.points, 7);
});

test('at 20 points a case opens, gets a hearing and is closed', async () => {
  const { access: staff } = await demo('invigilator');
  await call('POST', '/cards', card('s2', 'o8'), staff);
  const office = await become(staff, 'admin');
  const found = (await call('GET', '/cases', undefined, office)).body.find((item: any) => item.studentId === 's2');
  assert.equal(found.points, 20);
  assert.equal((await call('POST', `/cases/${found.id}/hearing`, { at: now + 3 * DAY }, office)).status, 200);
  assert.equal((await call('POST', `/cases/${found.id}/close`, { outcome: 'suspended', note: 'Sent someone else.' }, office)).status, 200);
  assert.equal((await call('GET', '/students/s2/points', undefined, office)).body.points, 0);
});

test('students cannot reach other students', async () => {
  const { access } = await demo('student');
  assert.equal((await call('GET', '/students/s4/points', undefined, access)).status, 404);
  assert.equal((await call('GET', '/cards/c1', undefined, access)).status, 404);
  assert.equal((await call('GET', '/cases', undefined, access)).status, 403);
  const text = JSON.stringify((await call('GET', '/state', undefined, access)).body);
  for (const secret of ['Ebuka', 'Nkem', 'password', '20231129340']) assert.ok(!text.includes(secret), secret);
});

test('a card is refused without sign-in, for the wrong role, twice, or with a missing signature', async () => {
  const { access } = await demo('invigilator');
  assert.equal((await call('POST', '/cards', card('s2', 'o2'))).status, 401);
  assert.equal((await call('POST', '/cards', card('s2', 'o2'), `${access}x`)).status, 401);
  assert.equal((await call('POST', '/cards', card('s2', 'o2'), await become(access, 'student'))).status, 403);
  assert.equal((await call('POST', '/cards', card('s2', 'o2', { signatures: signatures.slice(1) }), access)).status, 409);
  const both = await Promise.all([call('POST', '/cards', card('s2', 'o2'), access), call('POST', '/cards', card('s2', 'o2'), access)]);
  assert.deepEqual(both.map((item) => item.status).sort(), [201, 409], 'two taps make one card');
  assert.equal((await call('POST', '/cards', card('s3', 'o2', { photo: 'data:image/png;base64,aGVsbG8=' }), access)).status, 400);
  // A stroke with no start once closed the Android app for everyone who opened the card.
  for (const path of [' L91.5 42.4 L10 10', 'M10 10', 'M10 10 L', 'M1 1 LL2 2', 'M..,,--'])
    assert.equal((await call('POST', '/cards', card('s3', 'o2', { signatures: signatures.map((item) => ({ ...item, path })) }), access)).status, 400, path);
});

test('attendance, sheets and pictures', async () => {
  const { access } = await demo('invigilator');
  const marked = await call('PUT', `/exams/${LIVE_EXAM}/attendance/s4`, { present: true }, access);
  assert.ok(marked.body.data.attendance[LIVE_EXAM].s4);
  assert.equal((await call('PUT', `/exams/${LIVE_EXAM}/attendance/s4`, { present: false }, access)).body.data.attendance[LIVE_EXAM].s4, undefined);
  assert.equal((await call('GET', '/state', undefined, access)).body.data.attendance[LIVE_EXAM].s4, undefined);
  const saved = await call('POST', '/sheets', { examId: LIVE_EXAM, name: 'Page 1', photo: PIXEL }, access);
  const sheet = saved.body.data.sheets[0];
  const picture = await server.app.request(`/api${sheet.uri}`);
  assert.equal(picture.headers.get('content-type'), 'image/png');
  assert.equal((await server.app.request(`/api${sheet.uri.replace(/s=(.)/, (_: string, first: string) => `s=${first === 'A' ? 'B' : 'A'}`)}`)).status, 403);
  assert.equal((await call('DELETE', `/sheets/${sheet.id}`, undefined, access)).status, 200);
  assert.equal((await server.app.request(`/api${sheet.uri}`)).status, 404);
});

test('accounts: sign up, sign in, and the same answer for a wrong number or password', async () => {
  const person = { role: 'student', no: '20269000001', name: 'Sample Person', department: 'Physics', password: PASSWORD };
  assert.equal((await call('POST', '/auth/register', { ...person, password: 'short' })).status, 400);
  const made = await call('POST', '/auth/register', person);
  assert.equal(made.status, 201);
  assert.ok(made.body.state.data.exams.length > 0, 'joins the sample exams');
  assert.equal((await call('POST', '/auth/register', person)).status, 409);
  assert.equal((await call('POST', '/auth/login', { no: person.no, password: PASSWORD })).status, 200);
  const wrong = await call('POST', '/auth/login', { no: person.no, password: `${PASSWORD}x` });
  const nobody = await call('POST', '/auth/login', { no: '20269999999', password: PASSWORD });
  assert.deepEqual([wrong.status, wrong.body], [nobody.status, nobody.body]);
  assert.equal((await call('POST', '/auth/login', { no: '20231129274', password: PASSWORD })).status, 401, 'sample people have no password');
  const stored = await db.q('select password from users where no = $1', [person.no]);
  assert.ok(!stored[0]?.password.includes(PASSWORD));
});

test('too many wrong passwords are slowed down', async () => {
  const tries = [];
  for (let count = 0; count < 12; count += 1) tries.push((await call('POST', '/auth/login', { no: 'SP7777', password: 'nope' })).status);
  assert.deepEqual([tries[0], tries.at(-1)], [401, 429]);
});

test('refresh tokens work once, and a copied one closes the session', async () => {
  const first = await demo('student');
  const second = (await call('POST', '/auth/refresh', { refresh: first.refresh })).body;
  assert.ok(second.access && second.refresh !== first.refresh);
  now += 60_000;
  assert.equal((await call('POST', '/auth/refresh', { refresh: first.refresh })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { refresh: second.refresh })).status, 401);
});

test('access ends after 15 minutes, and signing out ends the session', async () => {
  const session = await demo('student');
  now += 16 * 60_000;
  assert.equal((await call('GET', '/state', undefined, session.access)).status, 401);
  const next = (await call('POST', '/auth/refresh', { refresh: session.refresh })).body;
  assert.equal((await call('GET', '/state', undefined, next.access)).status, 200);
  await call('POST', '/auth/logout', { refresh: next.refresh });
  assert.equal((await call('POST', '/auth/refresh', { refresh: next.refresh })).status, 401);
});

test('demo data stays fresh, and unused demos are removed', async () => {
  const session = await demo('invigilator');
  await call('POST', '/cards', card('s2', 'o2'), session.access);
  now += 2 * DAY;
  const { access } = (await call('POST', '/auth/refresh', { refresh: session.refresh })).body;
  assert.ok((await call('GET', '/exams?phase=live', undefined, access)).body.some((exam: any) => exam.id === LIVE_EXAM));
  now += 4 * DAY;
  await server.tidy();
  assert.equal((await db.q('select count(*)::int as n from schools where demo'))[0]?.n, 0);
});

test('a real school: first administrator, approval, an exam, and a password reset', async () => {
  const real = start(false);
  await real.prepare({ no: 'SP0001', name: 'Head Office', password: PASSWORD });
  await real.prepare({ no: 'SP0001', name: 'Head Office', password: 'ignored-the-second-time-1' });
  const ask = (method: string, path: string, body?: unknown, token?: string) => call(method, path, body, token, undefined, real);
  assert.equal((await ask('POST', '/demo', { role: 'admin' })).status, 404);
  const office = (await ask('POST', '/auth/login', { no: 'sp0001', password: PASSWORD })).body.access;
  const join = async (role: string, no: string, name: string) => (await ask('POST', '/auth/register', { role, no, name, department: 'Physics', password: PASSWORD })).body;
  const team = [];
  for (const [index, name] of ['Ada One', 'Ben Two', 'Cee Three'].entries()) team.push(await join('invigilator', `SP100${index}`, name));
  const pupil = await join('student', '20260000009', 'Dee Four');
  const ids = team.map((item) => item.state.me);
  assert.equal(team[0].state.data.users.length, 1, 'sees nobody before approval');
  for (const id of ids) assert.equal((await ask('POST', `/staff/${id}/review`, { approve: true }, office)).status, 200);
  const exam = { code: 'PHY 101', title: 'Mechanics', hall: 'Hall C', start: now + HOUR, end: now + 3 * HOUR, studentIds: [pupil.state.me], invigilatorIds: [ids[0]], chiefId: ids[1], officerId: ids[2] };
  const added = await ask('POST', '/exams', exam, office);
  assert.equal(added.status, 201);
  assert.equal((await ask('POST', '/demo/switch', { role: 'admin' }, pupil.access)).status, 404);

  await ask('POST', '/auth/forgot', { no: '20260000009' });
  const { code } = (await ask('POST', `/users/${pupil.state.me}/reset-code`, undefined, office)).body;
  assert.match(code, /^\d{8}$/);
  const fresh = `${PASSWORD}-new`;
  assert.equal((await ask('POST', '/auth/reset', { no: '20260000009', code: code === '00000000' ? '1' : '00000000', password: fresh })).status, 400);
  assert.equal((await ask('POST', '/auth/reset', { no: '20260000009', code, password: fresh })).status, 200);
  assert.equal((await ask('POST', '/auth/reset', { no: '20260000009', code, password: fresh })).status, 400, 'a code works once');
  assert.equal((await ask('POST', '/auth/login', { no: '20260000009', password: PASSWORD })).status, 401);
  assert.equal((await ask('POST', '/auth/login', { no: '20260000009', password: fresh })).status, 200);
});

test('the API describes itself', async () => {
  const { body } = await call('GET', '/openapi.json');
  assert.ok(Object.keys(body.paths).length >= 25);
  assert.ok(body.components.schemas.Card && body.components.securitySchemes.token);
  assert.equal((await server.app.request('/api/docs')).status, 200);
});
