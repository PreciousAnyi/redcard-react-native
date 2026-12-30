import { z } from '@hono/zod-openapi';

import type * as Shared from '../../shared/types.ts';

/** Whole strokes only. Android's drawing code closes the app on a path it cannot read, so a bad one must never be stored. */
const STROKES = /^M\d{1,3}(\.\d)? \d{1,3}(\.\d)?( [ML]\d{1,3}(\.\d)? \d{1,3}(\.\d)?)+$/;

// These describe the answers in the API docs. `satisfies` stops them drifting from the app's own types.
const Id = z.string().openapi({ example: 'card_mb1x2' });
const Time = z.number().int().openapi({ description: 'Milliseconds since 1970', example: 1798622100000 });
const Role = z.enum(['student', 'invigilator', 'admin']);
const Signer = z.enum(['invigilator', 'chief', 'officer']);
export const OutcomeSchema = z.enum(['cleared', 'warning', 'suspended']);

export const SignatureSchema = z.object({
  as: Signer,
  userId: z.string().min(1).max(60),
  path: z.string().max(20_000).regex(STROKES, 'This signature could not be read.').openapi({ description: 'SVG path on a 300 x 130 pad', example: 'M42 82 L74 66 L98 72' }),
}).openapi('Signature') satisfies z.ZodType<Shared.Signature>;
const User = z.object({
  id: Id, no: z.string().openapi({ example: '20231129274' }), name: z.string(), role: Role, department: z.string(), level: z.string().optional(),
  status: z.enum(['active', 'pending']), sample: z.boolean().optional(), reset: z.enum(['asked', 'approved']).optional(),
}).openapi('User') satisfies z.ZodType<Shared.User>;
export const OffenceSchema = z.object({ id: Id, title: z.string(), hint: z.string(), points: z.number().int() }).openapi('Offence') satisfies z.ZodType<Shared.Offence>;
export const ExamSchema = z.object({
  id: Id, code: z.string().openapi({ example: 'IMT 313' }), title: z.string(), hall: z.string(), start: Time, end: Time,
  studentIds: z.array(Id), invigilatorIds: z.array(Id), chiefId: Id, officerId: Id,
}).openapi('Exam') satisfies z.ZodType<Shared.Exam>;
export const CardSchema = z.object({
  id: Id, ref: z.string().openapi({ example: 'RC-0051' }), studentId: Id, examId: Id, offenceId: Id, offence: z.string(), points: z.number().int(), note: z.string(),
  photo: z.string().optional(), issuedBy: Id, issuedAt: Time, signatures: z.array(SignatureSchema), status: z.enum(['active', 'revoked', 'settled']),
  revoked: z.object({ by: Id, at: Time, reason: z.string() }).optional(),
  appeal: z.object({ reason: z.string(), at: Time, state: z.enum(['open', 'accepted', 'rejected']), decidedBy: Id.optional(), decidedAt: Time.optional(), note: z.string().optional() }).optional(),
}).openapi('Card') satisfies z.ZodType<Shared.Card>;
export const CaseSchema = z.object({
  id: Id, studentId: Id, openedAt: Time, points: z.number().int(), state: z.enum(['open', 'scheduled', 'closed', 'dropped']),
  hearingAt: Time.optional(), outcome: OutcomeSchema.optional(), note: z.string().optional(), closedAt: Time.optional(),
}).openapi('Case') satisfies z.ZodType<Shared.Case>;
const Sheet = z.object({ id: Id, examId: Id, name: z.string(), takenBy: Id, at: Time, uri: z.string() }).openapi('Sheet') satisfies z.ZodType<Shared.Sheet>;
const Notice = z.object({ id: Id, title: z.string(), body: z.string(), at: Time, by: Id }).openapi('Notice') satisfies z.ZodType<Shared.Notice>;
const Event = z.object({
  id: Id, at: Time, kind: z.enum(['issued', 'revoked', 'appeal', 'decision', 'case', 'staff', 'offence']), title: z.string(), body: z.string(), by: Id, to: z.array(Id),
  cardId: Id.optional(), caseId: Id.optional(),
}).openapi('Event') satisfies z.ZodType<Shared.Event>;
const Records = z.object({
  users: z.array(User), offences: z.array(OffenceSchema), exams: z.array(ExamSchema), cards: z.array(CardSchema), cases: z.array(CaseSchema), sheets: z.array(Sheet),
  attendance: z.record(z.string(), z.record(z.string(), Time)), notices: z.array(Notice), events: z.array(Event), seen: z.record(z.string(), Time),
}).openapi('Records', { description: 'Everything the signed-in person may see, and nothing else' }) satisfies z.ZodType<Shared.Data>;

export const StateSchema = z.object({ me: Id, demo: z.boolean(), data: Records, cardId: Id.optional(), code: z.string().optional() }).openapi('State');
export const SessionSchema = z.object({ access: z.string(), refresh: z.string(), state: StateSchema }).openapi('Session');
export const TokensSchema = z.object({ access: z.string(), refresh: z.string() }).openapi('Tokens');
export const PointsSchema = z.object({ studentId: Id, points: z.number().int(), standing: z.enum(['clear', 'noted', 'yellow', 'red']) }).openapi('Points');
export const ProblemSchema = z.object({ error: z.string(), field: z.string().optional() }).openapi('Problem');
export const OkSchema = z.object({ ok: z.literal(true) });
export type State = z.infer<typeof StateSchema>;
