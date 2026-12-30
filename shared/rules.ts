import type { Card, Case, Data, Event, Exam, Notice, Outcome, Role, Signature, Signer, User } from './types.ts';

export const YELLOW_AT = 10;
export const RED_AT = 20;
export const MAX_POINTS = 20;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const LATE_ENTRY = DAY;
export const REVOKE_WINDOW = DAY;
export const APPEAL_WINDOW = 7 * DAY;
export const SIGNERS: Signer[] = ['invigilator', 'chief', 'officer'];
export const OUTCOMES: Record<Outcome, string> = { cleared: 'Cleared', warning: 'Written warning', suspended: 'Suspended for a semester' };

/** A rule was broken. The message is safe to show to the person using the app. */
export class RuleError extends Error {}
function must(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RuleError(message);
}

let last = 0;
export function newId(prefix: string, now: number): string {
  last += 1;
  return `${prefix}_${now.toString(36)}${last.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/* ---------- reading ---------- */

export type Standing = 'clear' | 'noted' | 'yellow' | 'red';
export const standingOf = (points: number): Standing => (points >= RED_AT ? 'red' : points >= YELLOW_AT ? 'yellow' : points > 0 ? 'noted' : 'clear');
export const STANDING: Record<Standing, { label: string; text: string }> = {
  clear: { label: 'Clear', text: 'No points on record.' },
  noted: { label: 'On record', text: 'Some points on record. Stay below 10 to avoid a yellow card.' },
  yellow: { label: 'Yellow card', text: 'Halfway or more. At 20 points the exam committee steps in.' },
  red: { label: 'Red card', text: 'The limit is reached. The exam committee has the case.' },
};

export const pointsOf = (data: Data, studentId: string): number => data.cards.reduce((sum, card) => (card.studentId === studentId && card.status === 'active' ? sum + card.points : sum), 0);

export const userOf = (data: Data, id: string): User | undefined => data.users.find((user) => user.id === id);
export const examOf = (data: Data, id: string): Exam | undefined => data.exams.find((exam) => exam.id === id);
export const byNumber = (data: Data, no: string): User | undefined => {
  const wanted = no.trim().toUpperCase();
  return data.users.find((user) => user.no.toUpperCase() === wanted);
};

export type ExamPhase = 'upcoming' | 'live' | 'past';
export const phaseOf = (exam: Exam, now: number): ExamPhase => (now < exam.start ? 'upcoming' : now <= exam.end ? 'live' : 'past');
export const acceptsCards = (exam: Exam, now: number): boolean => now >= exam.start && now <= exam.end + LATE_ENTRY;

/** Students see their own cards, invigilators the ones they issued, administrators all. Newest first. */
export function cardsFor(data: Data, user: User): Card[] {
  const mine = data.cards.filter((card) => user.role === 'admin' || (user.role === 'student' ? card.studentId === user.id : card.issuedBy === user.id));
  return mine.sort((a, b) => b.issuedAt - a.issuedAt);
}
export function examsFor(data: Data, user: User): Exam[] {
  const mine = data.exams.filter((exam) => user.role === 'admin' || (user.role === 'student' ? exam.studentIds.includes(user.id) : works(exam, user.id)));
  return mine.sort((a, b) => a.start - b.start);
}
const works = (exam: Exam, userId: string): boolean => exam.invigilatorIds.includes(userId) || exam.chiefId === userId || exam.officerId === userId;

export const eventsFor = (data: Data, userId: string): Event[] => data.events.filter((event) => event.to.includes(userId)).sort((a, b) => b.at - a.at);
export const unseen = (data: Data, userId: string): number => eventsFor(data, userId).filter((event) => event.at > (data.seen[userId] ?? 0)).length;

export function canRevoke(card: Card, user: User, now: number): boolean {
  if (card.status !== 'active' || user.status !== 'active') return false;
  return user.role === 'admin' || (user.role === 'invigilator' && card.issuedBy === user.id && now - card.issuedAt <= REVOKE_WINDOW);
}
export const canAppeal = (card: Card, user: User, now: number): boolean => card.studentId === user.id && card.status === 'active' && !card.appeal && now - card.issuedAt <= APPEAL_WINDOW;

/* ---------- changing ---------- */

const admins = (data: Data): string[] => data.users.filter((user) => user.role === 'admin').map((user) => user.id);
const event = (now: number, kind: Event['kind'], by: string, to: string[], title: string, body: string, link: Pick<Event, 'cardId' | 'caseId'> = {}): Event => ({
  id: newId('ev', now), at: now, kind, by, to: [...new Set(to)].filter((id) => id !== by), title, body, ...link,
});
const swap = <T extends { id: string }>(list: T[], next: T): T[] => list.map((item) => (item.id === next.id ? next : item));
const allow = (user: User, role: Role, message: string): void => {
  must(user.status === 'active', 'Your account is still waiting for approval.');
  must(user.role === role, message);
};

/** Opens a committee case at the limit, and drops an undecided one when points fall back below it. */
function syncCase(data: Data, studentId: string, by: string, now: number): Data {
  const points = pointsOf(data, studentId);
  const current = data.cases.find((item) => item.studentId === studentId && (item.state === 'open' || item.state === 'scheduled'));
  const name = userOf(data, studentId)?.name ?? 'Student';
  if (points >= RED_AT) {
    if (current) return { ...data, cases: swap(data.cases, { ...current, points }) };
    const opened: Case = { id: newId('case', now), studentId, openedAt: now, points, state: 'open' };
    return {
      ...data,
      cases: [opened, ...data.cases],
      events: [
        event(now, 'case', by, admins(data), 'New committee case', `${name} has reached ${points} points.`, { caseId: opened.id }),
        event(now, 'case', by, [studentId], 'Your case is with the committee', `You have reached ${points} points. You will be told the hearing date here.`, { caseId: opened.id }),
        ...data.events,
      ],
    };
  }
  if (!current) return data;
  return {
    ...data,
    cases: swap(data.cases, { ...current, points, state: 'dropped', closedAt: now }),
    events: [event(now, 'case', by, [...admins(data), studentId], 'Case dropped', `${name} is back to ${points} points, below the limit.`, { caseId: current.id }), ...data.events],
  };
}

export type IssueInput = { examId: string; studentId: string; offenceId: string; note?: string; photo?: string; signatures: Signature[] };

/** Why this card cannot be issued, or null when it can. Signatures are checked separately, at the end. */
export function issueBlock(data: Data, user: User, input: Pick<IssueInput, 'examId' | 'studentId' | 'offenceId'>, now: number): string | null {
  const exam = examOf(data, input.examId);
  if (user.status !== 'active') return 'Your account is still waiting for approval.';
  if (user.role !== 'invigilator') return 'Only invigilators can issue cards.';
  if (!exam) return 'Choose an exam first.';
  if (!works(exam, user.id)) return `You are not on duty for ${exam.code}.`;
  if (now < exam.start) return `${exam.code} has not started yet.`;
  if (!acceptsCards(exam, now)) return 'Cards can only be added up to 24 hours after an exam.';
  if (!exam.studentIds.includes(input.studentId)) return `This student is not on the ${exam.code} exam list.`;
  if (data.cards.some((card) => card.examId === exam.id && card.studentId === input.studentId && card.offenceId === input.offenceId && card.status === 'active')) return 'This student already has a card for this offence in this exam.';
  return null;
}

export function issueCard(data: Data, user: User, input: IssueInput, now: number): { data: Data; card: Card } {
  const blocked = issueBlock(data, user, input, now);
  must(!blocked, blocked ?? '');
  const offence = data.offences.find((item) => item.id === input.offenceId);
  must(offence, 'Choose an offence first.');
  const exam = examOf(data, input.examId) as Exam;
  const expected: Record<Signer, string> = { invigilator: user.id, chief: exam.chiefId, officer: exam.officerId };
  for (const as of SIGNERS) {
    const found = input.signatures.find((item) => item.as === as);
    must(found?.path && found.userId === expected[as], 'All three people must sign before the card is issued.');
  }
  const number = data.cards.reduce((max, card) => Math.max(max, Number(card.ref.slice(3)) || 0), 0) + 1;
  const card: Card = {
    id: newId('card', now),
    ref: `RC-${String(number).padStart(4, '0')}`,
    studentId: input.studentId,
    examId: exam.id,
    offenceId: offence.id,
    offence: offence.title,
    points: offence.points,
    note: input.note?.trim() ?? '',
    photo: input.photo,
    issuedBy: user.id,
    issuedAt: now,
    signatures: input.signatures,
    status: 'active',
  };
  const name = userOf(data, card.studentId)?.name ?? 'A student';
  const next: Data = {
    ...data,
    cards: [card, ...data.cards],
    events: [
      event(now, 'issued', user.id, [card.studentId], `${card.points} points: ${card.offence}`, `You received a card in ${exam.code}. You have 7 days to appeal.`, { cardId: card.id }),
      event(now, 'issued', user.id, admins(data), `Card issued in ${exam.code}`, `${name}, ${card.offence.toLowerCase()}, ${card.points} points.`, { cardId: card.id }),
      ...data.events,
    ],
  };
  return { data: syncCase(next, card.studentId, user.id, now), card };
}

function cancelCard(data: Data, card: Card, user: User, reason: string, now: number): Data {
  return { ...data, cards: swap(data.cards, { ...card, status: 'revoked', revoked: { by: user.id, at: now, reason } }) };
}

/** The card stays on file with the reason. Its points stop counting at once. */
export function revokeCard(data: Data, user: User, cardId: string, reason: string, now: number): Data {
  const card = data.cards.find((item) => item.id === cardId);
  must(card, 'This card could not be found.');
  must(canRevoke(card, user, now), card.status !== 'active' ? 'This card is no longer active.' : user.role === 'invigilator' && card.issuedBy === user.id ? 'You can revoke a card for 24 hours. Ask an administrator.' : 'You cannot revoke this card.');
  must(reason.trim().length >= 5, 'Give a short reason.');
  const closed: Card = card.appeal?.state === 'open' ? { ...card, appeal: { ...card.appeal, state: 'accepted', decidedBy: user.id, decidedAt: now, note: reason.trim() } } : card;
  const next = cancelCard(data, closed, user, reason.trim(), now);
  const told = { ...next, events: [event(now, 'revoked', user.id, [card.studentId, card.issuedBy, ...admins(data)], `${card.ref} revoked`, `${card.points} points removed. Reason: ${reason.trim()}`, { cardId }), ...next.events] };
  return syncCase(told, card.studentId, user.id, now);
}

export function appealCard(data: Data, user: User, cardId: string, reason: string, now: number): Data {
  const card = data.cards.find((item) => item.id === cardId);
  must(card && card.studentId === user.id, 'You can only appeal your own cards.');
  must(!card.appeal, 'You have already appealed this card.');
  must(canAppeal(card, user, now), card.status === 'active' ? 'The 7 days to appeal have passed.' : 'This card is no longer active.');
  must(reason.trim().length >= 10, 'Tell the committee a little more.');
  return {
    ...data,
    cards: swap(data.cards, { ...card, appeal: { reason: reason.trim(), at: now, state: 'open' } }),
    events: [event(now, 'appeal', user.id, admins(data), `Appeal on ${card.ref}`, `${user.name}: ${reason.trim()}`, { cardId }), ...data.events],
  };
}

export function decideAppeal(data: Data, user: User, cardId: string, accept: boolean, note: string, now: number): Data {
  allow(user, 'admin', 'Only administrators can decide appeals.');
  const card = data.cards.find((item) => item.id === cardId);
  must(card?.appeal?.state === 'open', 'There is no open appeal on this card.');
  must(note.trim().length >= 5, 'Give a short reason for the decision.');
  const decided: Card = { ...card, appeal: { ...card.appeal, state: accept ? 'accepted' : 'rejected', decidedBy: user.id, decidedAt: now, note: note.trim() } };
  const next = accept ? cancelCard(data, decided, user, `Appeal accepted: ${note.trim()}`, now) : { ...data, cards: swap(data.cards, decided) };
  const told = {
    ...next,
    events: [
      event(now, 'decision', user.id, [card.studentId], accept ? 'Your appeal was accepted' : 'Your appeal was not accepted', accept ? `${card.points} points removed. ${note.trim()}` : note.trim(), { cardId }),
      event(now, 'decision', user.id, [card.issuedBy], `Appeal on ${card.ref} ${accept ? 'accepted' : 'rejected'}`, note.trim(), { cardId }),
      ...next.events,
    ],
  };
  return syncCase(told, card.studentId, user.id, now);
}

export function scheduleHearing(data: Data, user: User, caseId: string, hearingAt: number, now: number): Data {
  allow(user, 'admin', 'Only administrators can set hearings.');
  const found = data.cases.find((item) => item.id === caseId);
  must(found && (found.state === 'open' || found.state === 'scheduled'), 'This case is already closed.');
  must(hearingAt > now, 'Choose a date in the future.');
  const day = new Date(hearingAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return {
    ...data,
    cases: swap(data.cases, { ...found, state: 'scheduled', hearingAt }),
    events: [event(now, 'case', user.id, [found.studentId], 'Hearing date set', `The committee will hear your case on ${day}.`, { caseId }), ...data.events],
  };
}

/** Closing a case settles the cards behind it, so the student starts again from zero. */
export function closeCase(data: Data, user: User, caseId: string, outcome: Outcome, note: string, now: number): Data {
  allow(user, 'admin', 'Only administrators can close cases.');
  const found = data.cases.find((item) => item.id === caseId);
  must(found && (found.state === 'open' || found.state === 'scheduled'), 'This case is already closed.');
  must(!data.cards.some((card) => card.studentId === found.studentId && card.appeal?.state === 'open' && card.status === 'active'), 'Decide the open appeal for this student first.');
  return {
    ...data,
    cases: swap(data.cases, { ...found, state: 'closed', outcome, note: note.trim(), closedAt: now }),
    cards: data.cards.map((card) => (card.studentId === found.studentId && card.status === 'active' ? { ...card, status: 'settled' } : card)),
    events: [event(now, 'case', user.id, [found.studentId], `Committee decision: ${OUTCOMES[outcome].toLowerCase()}`, note.trim() || 'Your points have been reset to 0.', { caseId }), ...data.events],
  };
}

export function setPresent(data: Data, user: User, examId: string, studentId: string, present: boolean, now: number): Data {
  const exam = examOf(data, examId);
  must(exam, 'This exam could not be found.');
  must(user.status === 'active' && (user.role === 'admin' || works(exam, user.id)), `You are not on duty for ${exam.code}.`);
  must(exam.studentIds.includes(studentId), `This student is not on the ${exam.code} exam list.`);
  must(acceptsCards(exam, now), now < exam.start ? `${exam.code} has not started yet.` : 'Attendance for this exam is closed.');
  const list = { ...data.attendance[examId] };
  if (present) list[studentId] ??= now;
  else delete list[studentId];
  return { ...data, attendance: { ...data.attendance, [examId]: list } };
}

export function reviewStaff(data: Data, user: User, staffId: string, approve: boolean, now: number): Data {
  allow(user, 'admin', 'Only administrators can approve staff.');
  const found = userOf(data, staffId);
  must(found?.status === 'pending', 'This account has already been reviewed.');
  if (!approve) return { ...data, users: data.users.filter((item) => item.id !== staffId) };
  return {
    ...data,
    users: swap(data.users, { ...found, status: 'active' }),
    events: [event(now, 'staff', user.id, [staffId], 'Your account is approved', 'You can now issue cards and take attendance.'), ...data.events],
  };
}

export function approveReset(data: Data, user: User, userId: string): Data {
  allow(user, 'admin', 'Only administrators can approve this.');
  const found = userOf(data, userId);
  must(found?.reset === 'asked', 'There is no request from this person.');
  return { ...data, users: swap(data.users, { ...found, reset: 'approved' }) };
}

export function setOffencePoints(data: Data, user: User, offenceId: string, points: number, now: number): Data {
  allow(user, 'admin', 'Only administrators can change points.');
  const found = data.offences.find((item) => item.id === offenceId);
  must(found, 'This offence could not be found.');
  must(Number.isInteger(points) && points >= 1 && points <= MAX_POINTS, `Points must be from 1 to ${MAX_POINTS}.`);
  if (found.points === points) return data;
  return {
    ...data,
    offences: swap(data.offences, { ...found, points }),
    events: [event(now, 'offence', user.id, data.users.filter((item) => item.role !== 'student').map((item) => item.id), 'Points changed', `${found.title}: ${found.points} to ${points} points. Older cards keep their points.`), ...data.events],
  };
}

export function addUser(data: Data, input: Pick<User, 'no' | 'name' | 'department'> & { role: 'student' | 'invigilator' }, now: number): { data: Data; user: User } {
  must(input.name.trim().split(/\s+/).length >= 2, 'Enter your first and last name.');
  must(/^[A-Z0-9/-]{4,20}$/i.test(input.no.trim()), input.role === 'student' ? 'Enter a valid registration number.' : 'Enter a valid staff number.');
  must(!byNumber(data, input.no), 'This number already has an account.');
  must(input.department.trim(), 'Enter your department.');
  const user: User = { ...input, id: newId('user', now), no: input.no.trim().toUpperCase(), name: input.name.trim().replace(/\s+/g, ' '), department: input.department.trim(), status: input.role === 'student' ? 'active' : 'pending' };
  const waiting = user.status === 'pending' ? [event(now, 'staff', user.id, admins(data), 'New invigilator', `${user.name} (${user.no}) is waiting for approval.`)] : [];
  return { data: { ...data, users: [...data.users, user], events: [...waiting, ...data.events] }, user };
}

export type ExamInput = Omit<Exam, 'id'>;
export function createExam(data: Data, user: User, input: ExamInput, now: number): { data: Data; exam: Exam } {
  allow(user, 'admin', 'Only administrators can add exams.');
  must(input.code.trim().length >= 3 && input.title.trim().length >= 3, 'Enter the course code and title.');
  must(input.hall.trim(), 'Enter the hall.');
  must(input.start > now, 'Choose a start time in the future.');
  must(input.end > input.start && input.end - input.start <= 6 * HOUR, 'An exam can last up to 6 hours.');
  must(input.studentIds.length > 0 && input.studentIds.every((id) => userOf(data, id)?.role === 'student'), 'Choose at least one student.');
  const team = [...input.invigilatorIds, input.chiefId, input.officerId];
  must(input.invigilatorIds.length > 0, 'Choose at least one invigilator.');
  must(team.every((id) => { const found = userOf(data, id); return found?.role === 'invigilator' && found.status === 'active'; }), 'Choose a chief invigilator and an exam officer.');
  must(new Set(team).size === team.length, 'Each person can only have one job in an exam.');
  const exam: Exam = { ...input, id: newId('exam', now), code: input.code.trim().toUpperCase(), title: input.title.trim(), hall: input.hall.trim(), studentIds: [...new Set(input.studentIds)] };
  return { exam, data: { ...data, exams: [...data.exams, exam], events: [event(now, 'staff', user.id, team, `You are on duty for ${exam.code}`, `${exam.title}, in ${exam.hall}.`), ...data.events] } };
}

export function postNotice(data: Data, user: User, title: string, body: string, now: number): Data {
  allow(user, 'admin', 'Only administrators can post news.');
  must(title.trim().length >= 4 && body.trim().length >= 10, 'Write a title and a short message.');
  const notice: Notice = { id: newId('news', now), title: title.trim(), body: body.trim(), at: now, by: user.id };
  return { ...data, notices: [notice, ...data.notices] };
}

export function addSheet(data: Data, user: User, examId: string, name: string, uri: string, now: number): Data {
  const exam = examOf(data, examId);
  must(exam, 'Choose an exam first.');
  must(user.status === 'active' && (user.role === 'admin' || works(exam, user.id)), `You are not on duty for ${exam.code}.`);
  must(now >= exam.start, `${exam.code} has not started yet.`);
  must(name.trim(), 'Give the photo a name.');
  return { ...data, sheets: [{ id: newId('sheet', now), examId, name: name.trim(), takenBy: user.id, at: now, uri }, ...data.sheets] };
}
export function removeSheet(data: Data, user: User, sheetId: string): Data {
  const sheet = data.sheets.find((item) => item.id === sheetId);
  must(sheet, 'This photo could not be found.');
  must(user.role === 'admin' || sheet.takenBy === user.id, 'Only the person who took this photo can delete it.');
  return { ...data, sheets: data.sheets.filter((item) => item.id !== sheetId) };
}

/**
 * The part of the records one person may see. Students get only their own; invigilators get the exams
 * they work in, but not a student's points, so past cards cannot colour a new decision.
 */
export function scope(data: Data, user: User): Data {
  const hidden = (item: User): User => ({ id: item.id, no: '', name: item.name, role: item.role, department: item.department, status: item.status });
  const events = data.events.filter((item) => item.to.includes(user.id)).map((item) => ({ ...item, to: [user.id] }));
  const seen = user.id in data.seen ? { [user.id]: data.seen[user.id] } : {};
  if (user.role === 'admin') return { ...data, events, seen };
  const exams = user.status === 'active' ? examsFor(data, user) : [];
  const cards = cardsFor(data, user);
  if (user.role === 'student') {
    const staff = new Set([...exams.flatMap((exam) => [exam.chiefId, exam.officerId]), ...cards.flatMap((card) => [card.issuedBy, card.revoked?.by, card.appeal?.decidedBy]), ...data.notices.map((item) => item.by)]);
    return {
      ...data, events, seen, sheets: [],
      // Students see that a card was signed, not the signatures themselves.
      cards: cards.map((card) => ({ ...card, signatures: card.signatures.map((item) => ({ ...item, path: '' })) })),
      users: data.users.filter((item) => item.id === user.id || staff.has(item.id)).map((item) => (item.id === user.id ? item : hidden(item))),
      exams: exams.map((exam) => ({ ...exam, studentIds: [user.id], invigilatorIds: [] })),
      cases: data.cases.filter((item) => item.studentId === user.id),
      attendance: Object.fromEntries(exams.filter((exam) => data.attendance[exam.id]?.[user.id]).map((exam) => [exam.id, { [user.id]: data.attendance[exam.id][user.id] }])),
    };
  }
  const examIds = new Set(exams.map((exam) => exam.id));
  const known = new Set([user.id, ...exams.flatMap((exam) => exam.studentIds), ...cards.map((card) => card.studentId)]);
  return {
    ...data, events, seen, exams, cards, cases: [],
    users: data.users.filter((item) => known.has(item.id) || (user.status === 'active' && item.role !== 'student' && item.status === 'active')).map(({ reset: _reset, ...item }) => item),
    sheets: data.sheets.filter((sheet) => sheet.takenBy === user.id || examIds.has(sheet.examId)),
    attendance: Object.fromEntries(Object.entries(data.attendance).filter(([id]) => examIds.has(id))),
  };
}

/* ---------- totals for the administrator ---------- */

export function overview(data: Data): { active: number; appeals: number; cases: number; waiting: number; byOffence: { title: string; count: number }[]; standings: Record<Standing, number> } {
  const live = data.cards.filter((card) => card.status !== 'revoked');
  const counts = new Map<string, number>();
  live.forEach((card) => counts.set(card.offence, (counts.get(card.offence) ?? 0) + 1));
  const standings: Record<Standing, number> = { clear: 0, noted: 0, yellow: 0, red: 0 };
  data.users.filter((user) => user.role === 'student').forEach((user) => { standings[standingOf(pointsOf(data, user.id))] += 1; });
  return {
    active: data.cards.filter((card) => card.status === 'active').length,
    appeals: data.cards.filter((card) => card.appeal?.state === 'open').length,
    cases: data.cases.filter((item) => item.state === 'open' || item.state === 'scheduled').length,
    waiting: data.users.filter((user) => user.status === 'pending' || user.reset === 'asked').length,
    byOffence: [...counts].map(([title, count]) => ({ title, count })).sort((a, b) => b.count - a.count),
    standings,
  };
}
/** Cards issued on each of the last `days` days, oldest first. */
export function perDay(data: Data, days: number, now: number): { at: number; count: number }[] {
  const today = new Date(now).setHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, index) => {
    const at = new Date(today).setDate(new Date(today).getDate() - (days - 1 - index));
    const end = new Date(at).setDate(new Date(at).getDate() + 1);
    return { at, count: data.cards.filter((card) => card.issuedAt >= at && card.issuedAt < end).length };
  });
}
