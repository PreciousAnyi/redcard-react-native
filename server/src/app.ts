import { randomUUID } from 'node:crypto';
import { upgradeWebSocket } from '@hono/node-server';
import { swaggerUI } from '@hono/swagger-ui';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { sign as signJwt, verify as verifyJwt } from 'hono/jwt';
import { secureHeaders } from 'hono/secure-headers';

import * as rules from '../../shared/rules.ts';
import { LIVE_EXAM, refresh as refreshSamples, seed } from '../../shared/seed.ts';
import type { Data, Role, User } from '../../shared/types.ts';
import type { Db, Query, Row } from './db.ts';
import { Live, type Socket } from './live.ts';
import { loadData, saveData } from './records.ts';
import { CardSchema, CaseSchema, ExamSchema, OffenceSchema, OkSchema, OutcomeSchema, PointsSchema, ProblemSchema, SessionSchema, SignatureSchema, StateSchema, TokensSchema, type State } from './schemas.ts';
import { checkPassword, digits, hashPassword, imageType, limiter, newToken, same, sha, sign } from './security.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ACCESS_LIFE = 15 * MINUTE;
const REFRESH_LIFE = 30 * DAY;
/** A lost answer may make a phone repeat a refresh. Inside this time that is not treated as theft. */
const REFRESH_GRACE = 30_000;
const MAIN = 'main';
const MAX_BODY = 4 * 1024 * 1024;

export type Options = {
  secret: string;
  /** Every visitor gets a private school full of sample data, removed after `demoLife`. */
  demo: boolean;
  demoLife?: number;
  /** Websites allowed to call the API. Empty means any, which is safe because no cookies are used. */
  origins?: string[];
  /** The number of trusted proxies in front of the server. With 0, forwarded addresses are ignored. */
  proxies?: number;
  now?: () => number;
};
type Claims = { sub: string; school: string; role: Role; exp: number };
type Env = { Variables: { claims: Claims } };
type C = Context<Env>;
type Status = 400 | 401 | 403 | 404 | 409 | 413 | 429;

export class Problem extends Error {
  status: Status;
  field: string | undefined;
  constructor(status: Status, message: string, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

const Password = z.string().min(10, 'Use at least 10 characters.').max(200).regex(/[A-Za-z]/, 'Add a letter.').regex(/\d/, 'Add a number.');
const Number_ = z.string().trim().min(1, 'Enter your number.').max(20);
const Text = (max: number) => z.string().trim().max(max, 'This is too long.');
const Picture = z.string().max(MAX_BODY).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'This picture could not be read.').openapi({ description: 'A JPEG, PNG or WebP picture as a data address', example: 'data:image/jpeg;base64,...' });

export function createApp(db: Db, options: Options) {
  const { secret, demo } = options;
  const clock = options.now ?? Date.now;
  const live = new Live();
  const perAddress = limiter(60, 10 * MINUTE);
  const perNumber = limiter(10, 15 * MINUTE);
  const perReset = limiter(5, 60 * MINUTE);
  const newSchools = limiter(20, 60 * MINUTE);

  /* ---------- helpers ---------- */

  const address = (c: C): string => {
    const proxies = options.proxies ?? 0;
    const forwarded = c.req.header('x-forwarded-for')?.split(',').map((part) => part.trim()) ?? [];
    return (proxies > 0 ? forwarded.at(-proxies) : undefined) ?? (c.env as Row | undefined)?.incoming?.socket?.remoteAddress ?? 'local';
  };
  const guard = (c: C, no?: string): void => {
    if (!perAddress.take(address(c)) || (no && !perNumber.take(no.toUpperCase()))) throw new Problem(429, 'Too many tries. Please wait a few minutes.');
  };

  /** Picture links carry a signature, so an <Image> can load them without a header. They last one to two days. */
  const link = (fileId: string): string => {
    const until = Math.floor(clock() / DAY) + 2;
    return `/files/${fileId}?u=${until}&s=${sign(`${fileId}.${until}`, secret)}`;
  };
  const state = (data: Data, user: User, school: Row, more: Pick<State, 'cardId' | 'code'> = {}): State => {
    const seen = rules.scope(data, user);
    return {
      me: user.id, demo: school.demo, ...more,
      data: { ...seen, cards: seen.cards.map((card) => (card.photo ? { ...card, photo: link(card.photo) } : card)), sheets: seen.sheets.map((sheet) => (sheet.uri === 'sample' ? sheet : { ...sheet, uri: link(sheet.uri) })) },
    };
  };
  const find = (data: Data, claims: Claims): User => {
    const user = rules.userOf(data, claims.sub);
    if (!user) throw new Problem(401, 'Please sign in again.');
    return user;
  };

  /** Reads a school's records. Sample data that has gone stale is moved forward first. */
  async function read(claims: Claims): Promise<{ data: Data; user: User; school: Row }> {
    const [school] = await db.q('select id, demo from schools where id = $1', [claims.school]);
    if (!school) throw new Problem(401, 'This demo has ended. Start a new one.');
    let data = await loadData(db.q, claims.school);
    if (school.demo && (rules.examOf(data, LIVE_EXAM)?.end ?? Infinity) < clock()) ({ data } = await locked(claims.school, (current) => ({ data: current })));
    return { data, user: find(data, claims), school };
  }

  /** One change at a time per school, so two people can never act on the same old record. */
  async function locked<T extends { data: Data }>(schoolId: string, work: (data: Data, q: Query, school: Row) => Promise<T> | T): Promise<T & { school: Row }> {
    return db.tx(async (q) => {
      const [school] = await q('select id, demo from schools where id = $1 for update', [schoolId]);
      if (!school) throw new Problem(401, 'This demo has ended. Start a new one.');
      await q('update schools set used_at = $2 where id = $1', [schoolId, new Date(clock())]);
      const before = await loadData(q, schoolId);
      const result = await work(school.demo ? refreshSamples(before, clock()) : before, q, school);
      await saveData(q, schoolId, before, result.data);
      return { ...result, school };
    });
  }

  /** Runs a rule as the signed-in person, saves it, tells everyone else, and answers with what they may now see. */
  async function change(claims: Claims, run: (data: Data, me: User, now: number, q: Query) => Promise<Data | ({ data: Data } & Pick<State, 'cardId' | 'code'>)> | Data | ({ data: Data } & Pick<State, 'cardId' | 'code'>)): Promise<State> {
    const result = await locked(claims.school, async (data, q) => {
      const made = await run(data, find(data, claims), clock(), q);
      return 'users' in made ? { data: made, more: {} } : { data: made.data, more: { ...(made.cardId && { cardId: made.cardId }), ...(made.code && { code: made.code }) } };
    });
    live.changed(claims.school);
    return state(result.data, find(result.data, claims), result.school, result.more);
  }

  async function keepPicture(q: Query, school: string, picture: string): Promise<string> {
    const bytes = Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64');
    const mime = imageType(bytes);
    if (!mime) throw new Problem(400, 'This picture could not be read.');
    const id = randomUUID();
    await q('insert into files (school_id, id, mime, bytes) values ($1, $2, $3, $4)', [school, id, mime, bytes]);
    return id;
  }

  async function tokens(q: Query, school: string, user: Pick<User, 'id' | 'role'>, family: string = randomUUID()): Promise<{ access: string; refresh: string }> {
    const refresh = newToken();
    await q('insert into sessions (token, family, school_id, user_id, expires_at) values ($1, $2, $3, $4, $5)', [sha(refresh), family, school, user.id, new Date(clock() + REFRESH_LIFE)]);
    const claims: Claims = { sub: user.id, school, role: user.role, exp: Math.floor((clock() + ACCESS_LIFE) / 1000) };
    return { access: await signJwt(claims, secret, 'HS256'), refresh };
  }
  const readToken = async (token: string): Promise<Claims> => {
    try {
      const claims = (await verifyJwt(token, secret, { alg: 'HS256', exp: false })) as unknown as Claims;
      if (claims.exp * 1000 > clock()) return claims;
    } catch { /* fall through */ }
    throw new Problem(401, 'Please sign in again.');
  };

  async function newSchool(q: Query): Promise<{ id: string; data: Data; school: Row }> {
    const id = `demo_${randomUUID()}`;
    await q('insert into schools (id, demo, used_at) values ($1, true, $2)', [id, new Date(clock())]);
    const data = seed(clock());
    await saveData(q, id, null, data);
    return { id, data, school: { id, demo: true } };
  }

  /* ---------- the app ---------- */

  const root = new OpenAPIHono<Env>({
    defaultHook: (result) => {
      if (result.success) return;
      const issue = result.error.issues[0];
      throw new Problem(400, issue?.message ?? 'Check what you entered.', issue?.path.join('.') || undefined);
    },
  });
  root.onError((error, c) => {
    if (error instanceof rules.RuleError) return c.json({ error: error.message }, 409);
    if (error instanceof Problem) return c.json({ error: error.message, ...(error.field && { field: error.field }) }, error.status);
    if ('status' in error && error.status === 400) return c.json({ error: 'The request could not be read.' }, 400);
    console.error('[error]', c.req.method, c.req.path, error);
    return c.json({ error: 'Something went wrong. Please try again.' }, 500);
  });
  root.notFound((c) => c.json({ error: 'Not found' }, 404));
  root.use('/api/*', secureHeaders({ crossOriginResourcePolicy: 'cross-origin' }));
  root.use('/api/*', cors({ origin: options.origins?.length ? options.origins : '*', allowHeaders: ['authorization', 'content-type'], allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], maxAge: 3600 }));
  root.use('/api/*', bodyLimit({ maxSize: MAX_BODY, onError: () => { throw new Problem(413, 'This picture is too large.'); } }));
  root.openAPIRegistry.registerComponent('securitySchemes', 'token', { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });

  type Route<B extends z.ZodType, R extends z.ZodType, Q extends z.ZodObject> = {
    tag: string;
    summary: string;
    /** Who may call it. Leave out for routes that need no sign-in. */
    roles?: Role[] | 'anyone';
    body?: B;
    query?: Q;
    answer: R;
    status?: 200 | 201;
    run: (input: { c: C; claims: Claims; body: z.infer<B>; query: z.infer<Q>; id: string; other: string }) => Promise<z.infer<R>>;
  };
  function route<R extends z.ZodType, B extends z.ZodType = z.ZodUndefined, Q extends z.ZodObject = z.ZodObject>(method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, spec: Route<B, R, Q>): void {
    const names = [...path.matchAll(/\{(\w+)\}/g)].map((match) => match[1] as string);
    const answer = (description: string) => ({ description, content: { 'application/json': { schema: ProblemSchema } } });
    const definition = createRoute({
      method,
      path: `/api${path}`,
      tags: [spec.tag],
      summary: spec.summary,
      ...(spec.roles && { security: [{ token: [] }], description: spec.roles === 'anyone' ? 'For anyone signed in.' : `For: ${spec.roles.join(', ')}.` }),
      request: {
        ...(names.length && { params: z.object(Object.fromEntries(names.map((name) => [name, z.string().max(80)]))) }),
        ...(spec.query && { query: spec.query }),
        ...(spec.body && { body: { required: true, content: { 'application/json': { schema: spec.body } } } }),
      },
      responses: {
        [spec.status ?? 200]: { description: 'Done', content: { 'application/json': { schema: spec.answer } } },
        400: answer('Something in the request is missing or wrong'),
        ...(spec.roles && { 401: answer('Not signed in'), 403: answer('Not allowed for this role') }),
        409: answer('A rule stops this. The message says which one'),
      },
    });
    const handler = async (c: C): Promise<Response> => {
      let claims = {} as Claims;
      if (spec.roles) {
        const header = c.req.header('authorization') ?? '';
        if (!header.startsWith('Bearer ')) throw new Problem(401, 'Please sign in.');
        claims = await readToken(header.slice(7));
        if (spec.roles !== 'anyone' && !spec.roles.includes(claims.role)) throw new Problem(403, 'Your role cannot do this.');
      }
      const valid = (part: string): any => (c.req as any).valid(part);
      const params = names.length ? valid('param') : {};
      const result = await spec.run({ c, claims, body: spec.body ? valid('json') : undefined, query: spec.query ? valid('query') : {}, id: params.id ?? '', other: params.studentId ?? '' } as Parameters<typeof spec.run>[0]);
      return c.json(result as object, spec.status ?? 200);
    };
    root.openapi(definition, handler as never);
  }

  /* ---------- sign-in ---------- */

  route('get', '/health', { tag: 'Server', summary: 'Is the server up?', answer: z.object({ ok: z.literal(true), demo: z.boolean() }), run: async () => { await db.q('select 1'); return { ok: true as const, demo }; } });

  route('post', '/auth/register', {
    tag: 'Sign-in', summary: 'Create a student or invigilator account', status: 201, answer: SessionSchema,
    body: z.object({ role: z.enum(['student', 'invigilator']), no: Number_, name: Text(80), department: Text(80), password: Password }),
    run: async ({ c, body: { password, ...person } }) => {
      guard(c);
      if (demo && !newSchools.take(address(c))) throw new Problem(429, 'Too many new accounts. Please wait an hour.');
      const hash = await hashPassword(password);
      return db.tx(async (q) => {
        if ((await q('select 1 from users where upper(no) = upper($1) and password is not null', [person.no])).length) throw new rules.RuleError('This number already has an account.');
        const place = demo ? await newSchool(q) : { id: MAIN, school: { id: MAIN, demo: false }, data: await lockMain(q) };
        const made = rules.addUser(place.data, person, clock());
        // In the demo a new student joins the sample exams, so there is something to see.
        const joined: Data = place.school.demo && made.user.role === 'student' ? { ...made.data, exams: made.data.exams.map((exam) => (exam.end > clock() ? { ...exam, studentIds: [...exam.studentIds, made.user.id] } : exam)) } : made.data;
        await saveData(q, place.id, place.data, joined);
        await q('update users set password = $3 where school_id = $1 and id = $2', [place.id, made.user.id, hash]);
        return { ...(await tokens(q, place.id, made.user)), state: state(joined, made.user, place.school) };
      });
    },
  });
  async function lockMain(q: Query): Promise<Data> {
    await q('select id from schools where id = $1 for update', [MAIN]);
    return loadData(q, MAIN);
  }

  route('post', '/auth/login', {
    tag: 'Sign-in', summary: 'Sign in with a registration or staff number', answer: SessionSchema, body: z.object({ no: Number_, password: z.string().min(1, 'Enter your password.').max(200) }),
    run: async ({ c, body }) => {
      guard(c, body.no);
      const [row] = await db.q('select school_id, id, role, password from users where upper(no) = upper($1) and password is not null', [body.no]);
      if (!(await checkPassword(body.password, row?.password ?? null)) || !row) throw new Problem(401, 'The number or password is wrong.');
      const pair = await tokens(db.q, row.school_id, row as User);
      const { data, user, school } = await read({ sub: row.id, school: row.school_id, role: row.role, exp: 0 });
      return { ...pair, state: state(data, user, school) };
    },
  });

  route('post', '/auth/refresh', {
    tag: 'Sign-in', summary: 'Swap a refresh token for a new pair', answer: TokensSchema, body: z.object({ refresh: z.string().min(20).max(100) }),
    run: async ({ body }) => {
      const pair = await db.tx(async (q) => {
        const [row] = await q('select s.*, u.role from sessions s join users u on u.school_id = s.school_id and u.id = s.user_id where token = $1 for update of s', [sha(body.refresh)]);
        if (!row || new Date(row.expires_at).getTime() < clock()) return null;
        if (row.replaced_at && clock() - new Date(row.replaced_at).getTime() > REFRESH_GRACE) {
          // An old token came back: someone copied it. Close the whole chain.
          await q('delete from sessions where family = $1', [row.family]);
          return null;
        }
        if (!row.replaced_at) await q('update sessions set replaced_at = $2 where token = $1', [row.token, new Date(clock())]);
        return tokens(q, row.school_id, { id: row.user_id, role: row.role }, row.family);
      });
      if (!pair) throw new Problem(401, 'Please sign in again.');
      return pair;
    },
  });

  route('post', '/auth/logout', {
    tag: 'Sign-in', summary: 'End this session', answer: OkSchema, body: z.object({ refresh: z.string().max(100) }),
    run: async ({ body }) => { await db.q('delete from sessions where family in (select family from sessions where token = $1)', [sha(body.refresh)]); return { ok: true as const }; },
  });

  route('post', '/auth/forgot', {
    tag: 'Sign-in', summary: 'Ask the Exams Office for a password reset', answer: OkSchema, body: z.object({ no: Number_ }),
    run: async ({ c, body }) => {
      guard(c);
      const [row] = await db.q('select school_id, id from users where upper(no) = upper($1) and password is not null', [body.no]);
      // The answer is the same either way, so nobody can find out which numbers have accounts.
      if (row && perReset.take(body.no.toUpperCase())) {
        await db.q("update users set reset = 'asked', reset_code = null where school_id = $1 and id = $2", [row.school_id, row.id]);
        live.changed(row.school_id);
      }
      return { ok: true as const };
    },
  });
  route('post', '/auth/reset', {
    tag: 'Sign-in', summary: 'Set a new password with the code from the Exams Office', answer: OkSchema, body: z.object({ no: Number_, code: z.string().trim().max(12), password: Password }),
    run: async ({ c, body }) => {
      guard(c, body.no);
      const [row] = await db.q("select school_id, id, reset_code from users where upper(no) = upper($1) and password is not null and reset = 'approved' and reset_expires > $2", [body.no, new Date(clock())]);
      if (!row || !same(row.reset_code ?? '', sha(`${row.id}.${body.code}`))) throw new Problem(400, 'The code is wrong or has expired.', 'code');
      const hash = await hashPassword(body.password);
      await db.tx(async (q) => {
        await q('update users set password = $3, reset = null, reset_code = null, reset_expires = null where school_id = $1 and id = $2', [row.school_id, row.id, hash]);
        await q('delete from sessions where school_id = $1 and user_id = $2', [row.school_id, row.id]);
      });
      return { ok: true as const };
    },
  });

  if (demo) {
    const Sample = z.object({ role: z.enum(['student', 'invigilator', 'admin']) });
    const SAMPLES: Record<Role, string> = { student: 's1', invigilator: 'i1', admin: 'a1' };
    route('post', '/demo', {
      tag: 'Demo', summary: 'Open a private school with sample data', status: 201, answer: SessionSchema, body: Sample,
      run: async ({ c, body }) => {
        if (!newSchools.take(address(c))) throw new Problem(429, 'Too many demos from here. Please wait an hour.');
        return db.tx(async (q) => {
          const { id, data, school } = await newSchool(q);
          const user = rules.userOf(data, SAMPLES[body.role]) as User;
          return { ...(await tokens(q, id, user)), state: state(data, user, school) };
        });
      },
    });
    route('post', '/demo/switch', {
      tag: 'Demo', summary: 'See the same demo school as someone else', roles: 'anyone', answer: SessionSchema, body: Sample,
      run: async ({ claims, body }) => {
        const { data, school } = await read(claims);
        const user = rules.userOf(data, SAMPLES[body.role]);
        // Only sample people, only in demo schools: never a way into a real account.
        if (!school.demo || !user?.sample) throw new Problem(403, 'This only works in the demo.');
        return { ...(await tokens(db.q, claims.school, user)), state: state(data, user, school) };
      },
    });
  }

  /* ---------- reading ---------- */

  route('get', '/state', { tag: 'Records', summary: 'Everything I may see', roles: 'anyone', answer: StateSchema, run: async ({ claims }) => { const { data, user, school } = await read(claims); return state(data, user, school); } });
  route('get', '/offences', { tag: 'Records', summary: 'Offences and their points', roles: 'anyone', answer: z.array(OffenceSchema), run: async ({ claims }) => (await read(claims)).data.offences });
  route('get', '/exams', {
    tag: 'Records', summary: 'My exams', roles: 'anyone', answer: z.array(ExamSchema), query: z.object({ phase: z.enum(['upcoming', 'live', 'past']).optional() }),
    run: async ({ claims, query }) => { const { data, user } = await read(claims); return rules.scope(data, user).exams.filter((exam) => !query.phase || rules.phaseOf(exam, clock()) === query.phase); },
  });
  route('get', '/cards', { tag: 'Records', summary: 'Cards I may see, newest first', roles: 'anyone', answer: z.array(CardSchema), run: async ({ claims }) => { const { data, user, school } = await read(claims); return state(data, user, school).data.cards; } });
  route('get', '/cards/{id}', {
    tag: 'Records', summary: 'One card', roles: 'anyone', answer: CardSchema,
    run: async ({ claims, id }) => {
      const { data, user, school } = await read(claims);
      const card = state(data, user, school).data.cards.find((item) => item.id === id);
      if (!card) throw new Problem(404, 'This card could not be found.');
      return card;
    },
  });
  route('get', '/cases', { tag: 'Records', summary: 'Committee cases', roles: ['admin'], answer: z.array(CaseSchema), run: async ({ claims }) => (await read(claims)).data.cases });
  route('get', '/students/{id}/points', {
    tag: 'Records', summary: "A student's points and standing", roles: ['student', 'admin'], answer: PointsSchema,
    run: async ({ claims, id }) => {
      const { data, user } = await read(claims);
      if ((user.role !== 'admin' && user.id !== id) || rules.userOf(data, id)?.role !== 'student') throw new Problem(404, 'This student could not be found.');
      const points = rules.pointsOf(data, id);
      return { studentId: id, points, standing: rules.standingOf(points) };
    },
  });

  /* ---------- changing ---------- */

  const Reason = z.object({ reason: Text(500) });
  route('post', '/cards', {
    tag: 'Cards', summary: 'Issue a card', roles: ['invigilator'], status: 201, answer: StateSchema,
    body: z.object({ examId: Text(80), studentId: Text(80), offenceId: Text(80), note: Text(500).optional(), photo: Picture.optional(), signatures: z.array(SignatureSchema).max(3) }),
    run: ({ claims, body: { photo, ...input } }) => change(claims, async (data, me, now, q) => {
      const { data: next, card } = rules.issueCard(data, me, { ...input, note: input.note ?? '' }, now);
      if (!photo) return { data: next, cardId: card.id };
      const kept = { ...card, photo: await keepPicture(q, claims.school, photo) };
      return { data: { ...next, cards: next.cards.map((item) => (item.id === card.id ? kept : item)) }, cardId: card.id };
    }),
  });
  route('post', '/cards/{id}/revoke', { tag: 'Cards', summary: 'Take a card back', roles: ['invigilator', 'admin'], answer: StateSchema, body: Reason, run: ({ claims, id, body }) => change(claims, (data, me, now) => rules.revokeCard(data, me, id, body.reason, now)) });
  route('post', '/cards/{id}/appeal', { tag: 'Cards', summary: 'Appeal my card', roles: ['student'], answer: StateSchema, body: Reason, run: ({ claims, id, body }) => change(claims, (data, me, now) => rules.appealCard(data, me, id, body.reason, now)) });
  route('post', '/cards/{id}/decision', { tag: 'Cards', summary: 'Decide an appeal', roles: ['admin'], answer: StateSchema, body: z.object({ accept: z.boolean(), note: Text(500) }), run: ({ claims, id, body }) => change(claims, (data, me, now) => rules.decideAppeal(data, me, id, body.accept, body.note, now)) });

  route('post', '/cases/{id}/hearing', { tag: 'Cases', summary: 'Set the hearing date', roles: ['admin'], answer: StateSchema, body: z.object({ at: z.number().int() }), run: ({ claims, id, body }) => change(claims, (data, me, now) => rules.scheduleHearing(data, me, id, body.at, now)) });
  route('post', '/cases/{id}/close', { tag: 'Cases', summary: 'Record the decision and settle the points', roles: ['admin'], answer: StateSchema, body: z.object({ outcome: OutcomeSchema, note: Text(500) }), run: ({ claims, id, body }) => change(claims, (data, me, now) => rules.closeCase(data, me, id, body.outcome, body.note, now)) });

  route('post', '/exams', {
    tag: 'Exams', summary: 'Add an exam', roles: ['admin'], status: 201, answer: StateSchema, body: ExamSchema.omit({ id: true }),
    run: ({ claims, body }) => change(claims, (data, me, now) => rules.createExam(data, me, body, now).data),
  });
  route('put', '/exams/{id}/attendance/{studentId}', { tag: 'Exams', summary: 'Mark a student present or absent', roles: ['invigilator', 'admin'], answer: StateSchema, body: z.object({ present: z.boolean() }), run: ({ claims, id, other, body }) => change(claims, (data, me, now) => rules.setPresent(data, me, id, other, body.present, now)) });
  route('post', '/sheets', {
    tag: 'Exams', summary: 'Save a photo of an attendance sheet', roles: ['invigilator', 'admin'], status: 201, answer: StateSchema, body: z.object({ examId: Text(80), name: Text(80), photo: Picture }),
    run: ({ claims, body }) => change(claims, async (data, me, now, q) => {
      const next = rules.addSheet(data, me, body.examId, body.name, 'pending', now);
      const id = await keepPicture(q, claims.school, body.photo);
      return { ...next, sheets: next.sheets.map((sheet) => (sheet.uri === 'pending' ? { ...sheet, uri: id } : sheet)) };
    }),
  });
  route('delete', '/sheets/{id}', {
    tag: 'Exams', summary: 'Delete an attendance photo', roles: ['invigilator', 'admin'], answer: StateSchema,
    run: ({ claims, id }) => change(claims, async (data, me, _now, q) => {
      const next = rules.removeSheet(data, me, id);
      await q('delete from files where school_id = $1 and id = $2', [claims.school, data.sheets.find((sheet) => sheet.id === id)?.uri]);
      return next;
    }),
  });

  route('patch', '/offences/{id}', { tag: 'Office', summary: "Change an offence's points", roles: ['admin'], answer: StateSchema, body: z.object({ points: z.number() }), run: ({ claims, id, body }) => change(claims, (data, me, now) => rules.setOffencePoints(data, me, id, body.points, now)) });
  route('post', '/staff/{id}/review', { tag: 'Office', summary: 'Approve or decline a new invigilator', roles: ['admin'], answer: StateSchema, body: z.object({ approve: z.boolean() }), run: ({ claims, id, body }) => change(claims, (data, me, now) => rules.reviewStaff(data, me, id, body.approve, now)) });
  route('post', '/users/{id}/reset-code', {
    tag: 'Office', summary: 'Approve a password reset and get a one-time code to hand over', roles: ['admin'], answer: StateSchema,
    run: ({ claims, id }) => change(claims, async (data, me, now, q) => {
      const next = rules.approveReset(data, me, id);
      const code = digits(8);
      await q('update users set reset_code = $3, reset_expires = $4 where school_id = $1 and id = $2', [claims.school, id, sha(`${id}.${code}`), new Date(now + DAY)]);
      return { data: next, code };
    }),
  });
  route('post', '/notices', { tag: 'Office', summary: 'Post news', roles: ['admin'], status: 201, answer: StateSchema, body: z.object({ title: Text(120), body: Text(4000) }), run: ({ claims, body }) => change(claims, (data, me, now) => rules.postNotice(data, me, body.title, body.body, now)) });
  route('post', '/notifications/seen', { tag: 'Records', summary: 'Mark my notifications as read', roles: 'anyone', answer: StateSchema, run: ({ claims }) => change(claims, (data, me, now) => ({ ...data, seen: { ...data.seen, [me.id]: now } })) });

  root.get('/api/files/:id', async (c) => {
    const id = c.req.param('id');
    const until = c.req.query('u') ?? '';
    if (!same(c.req.query('s') ?? '', sign(`${id}.${until}`, secret)) || Number(until) * DAY < clock()) throw new Problem(403, 'This link has expired.');
    const [file] = await db.q('select mime, bytes from files where id = $1', [id]);
    if (!file) throw new Problem(404, 'This picture could not be found.');
    return c.body(new Uint8Array(file.bytes), 200, { 'content-type': file.mime, 'cache-control': 'private, max-age=86400' });
  });

  /** Sends "something changed" the moment it does. The app then asks for its own records. */
  root.get('/api/live', upgradeWebSocket(() => {
    let socket: Socket | undefined;
    let timer: NodeJS.Timeout | undefined;
    return {
      onOpen: (_, ws) => { socket = ws; timer = setTimeout(() => ws.close(4401, 'Sign in first'), 10_000); },
      onMessage: (message, ws) => {
        void readToken(String(message.data)).then((claims) => {
          clearTimeout(timer);
          live.join(claims.school, ws);
          // The app comes back with a fresh token.
          timer = setTimeout(() => ws.close(4401, 'Token expired'), claims.exp * 1000 - clock());
          ws.send('{"type":"ready"}');
        }, () => ws.close(4401, 'Sign in first'));
      },
      onClose: () => { clearTimeout(timer); if (socket) live.leave(socket); },
    };
  }));

  root.doc31('/api/openapi.json', {
    openapi: '3.1.0',
    info: { title: 'RedCard API', version: '1.0.0', description: 'Exam offences, points, appeals and committee cases. Sign in, or open a demo, then press Authorize and paste the `access` value.' },
  });
  root.get('/api/docs', swaggerUI({ url: '/api/openapi.json', title: 'RedCard API' }));

  return {
    app: root,
    live,
    /** Removes finished sessions and demo schools nobody has used for a while. */
    async tidy(): Promise<void> {
      await db.q('delete from sessions where expires_at < $1', [new Date(clock())]);
      await db.q('delete from schools where demo and used_at < $1', [new Date(clock() - (options.demoLife ?? 3 * DAY))]);
    },
    /** A real school needs one administrator to begin with. Existing ones are left alone. */
    async prepare(admin?: { no: string; name: string; password: string }): Promise<void> {
      await db.tx(async (q) => {
        const made = await q('insert into schools (id) values ($1) on conflict do nothing returning id', [MAIN]);
        const before = await loadData(q, MAIN);
        let next = made.length ? { ...before, offences: seed(clock()).offences } : before;
        const needed = admin && !before.users.some((user) => user.role === 'admin');
        if (needed) next = { ...next, users: [...next.users, { id: 'admin', no: admin.no.trim().toUpperCase(), name: admin.name, role: 'admin', department: 'Exams Office', status: 'active' }] };
        await saveData(q, MAIN, before, next);
        if (needed) await q("update users set password = $2 where school_id = $1 and id = 'admin'", [MAIN, await hashPassword(admin.password)]);
      });
    },
  };
}
