import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as rules from '../rules.ts';
import { LIVE_EXAM, refresh, sampleSignature, seed } from '../seed.ts';
import type { Data, Exam, Signature, User } from '../types.ts';

const NOW = new Date(2026, 11, 30, 10, 15).getTime();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const who = (data: Data, id: string): User => rules.userOf(data, id) as User;
const signatures: Signature[] = [
  { as: 'invigilator', userId: 'i1', path: sampleSignature('invigilator') },
  { as: 'chief', userId: 'i3', path: sampleSignature('chief') },
  { as: 'officer', userId: 'i4', path: sampleSignature('officer') },
];
const issue = (data: Data, studentId: string, offenceId: string, now = NOW, by = 'i1') => rules.issueCard(data, who(data, by), { examId: LIVE_EXAM, studentId, offenceId, signatures }, now);
const broken = (message: RegExp) => (error: unknown) => error instanceof rules.RuleError && message.test(error.message);

test('standing changes at 10 and 20 points', () => {
  assert.deepEqual([0, 1, 9, 10, 19, 20, 35].map(rules.standingOf), ['clear', 'noted', 'noted', 'yellow', 'yellow', 'red', 'red']);
});

test('sample data agrees with the rules', () => {
  const data = seed(NOW);
  for (const card of data.cards) {
    const exam = rules.examOf(data, card.examId) as Exam;
    assert.ok(exam.studentIds.includes(card.studentId), card.id);
    assert.ok(card.issuedAt >= exam.start && card.issuedAt <= exam.end, card.id);
    assert.ok(card.issuedAt <= NOW, card.id);
  }
  for (const user of data.users.filter((item) => item.role === 'student')) {
    const hasCase = data.cases.some((item) => item.studentId === user.id && item.state === 'open');
    assert.equal(rules.pointsOf(data, user.id) >= rules.RED_AT, hasCase, user.name);
  }
  assert.equal(data.cases[0].points, rules.pointsOf(data, 's4'));
  assert.equal(new Set(data.users.map((user) => user.no)).size, data.users.length);
});

test('issuing a card adds points, tells the student and the exams office, and does not touch the old data', () => {
  const before = seed(NOW);
  const copy = structuredClone(before);
  const { data, card } = issue(before, 's2', 'o2');
  assert.deepEqual(before, copy);
  assert.equal(rules.pointsOf(data, 's2'), 5);
  assert.equal(card.ref, 'RC-0051');
  assert.equal(rules.eventsFor(data, 's2')[0].cardId, card.id);
  assert.equal(rules.unseen(data, 's2'), 1);
  assert.ok(rules.eventsFor(data, 'a1').some((event) => event.cardId === card.id));
});

test('reaching 20 points opens one case, and more points update it', () => {
  let { data } = issue(seed(NOW), 's2', 'o6');
  assert.equal(data.cases.length, 1);
  ({ data } = issue(data, 's2', 'o2'));
  assert.equal(data.cases.length, 2);
  assert.equal(data.cases[0].studentId, 's2');
  ({ data } = issue(data, 's2', 'o1'));
  assert.equal(data.cases.length, 2);
  assert.equal(data.cases[0].points, 22);
});

test('cards are refused when they should be', () => {
  const data = seed(NOW);
  assert.throws(() => issue(data, 's9', 'o2'), broken(/exam list/));
  assert.throws(() => issue(data, 's1', 'o1'), broken(/already has a card/));
  assert.throws(() => issue(data, 's2', 'o2', NOW, 's1'), broken(/Only invigilators/));
  assert.throws(() => issue(data, 's2', 'o2', NOW, 'a1'), broken(/Only invigilators/));
  assert.throws(() => issue(data, 's2', 'o2', NOW, 'i5'), broken(/waiting for approval/));
  assert.throws(() => issue(data, 's2', 'o2', NOW + 3 * DAY), broken(/24 hours/));
  const start = rules.examOf(data, LIVE_EXAM)?.start ?? 0;
  assert.throws(() => issue(data, 's2', 'o2', start - 1), broken(/not started/));
  const other = { examId: 'exam_csc201', studentId: 's9', offenceId: 'o2', signatures };
  assert.throws(() => rules.issueCard(data, who(data, 'i1'), other, NOW), broken(/not on duty/));
});

test('all three signatures are needed, from the right people', () => {
  const data = seed(NOW);
  const input = { examId: LIVE_EXAM, studentId: 's2', offenceId: 'o2' };
  assert.throws(() => rules.issueCard(data, who(data, 'i1'), { ...input, signatures: signatures.slice(0, 2) }, NOW), broken(/three people/));
  assert.throws(() => rules.issueCard(data, who(data, 'i1'), { ...input, signatures: signatures.map((item) => ({ ...item, userId: 'i1' })) }, NOW), broken(/three people/));
  assert.throws(() => rules.issueCard(data, who(data, 'i1'), { ...input, signatures: signatures.map((item) => ({ ...item, path: '' })) }, NOW), broken(/three people/));
});

test('revoking removes the points, keeps the card, and drops an undecided case', () => {
  let { data } = issue(seed(NOW), 's2', 'o8');
  const card = data.cards[0];
  assert.equal(data.cases[0].state, 'open');
  assert.throws(() => rules.revokeCard(data, who(data, 'i1'), card.id, 'no', NOW), broken(/reason/));
  assert.throws(() => rules.revokeCard(data, who(data, 'i2'), card.id, 'Wrong student', NOW), broken(/cannot revoke/));
  assert.throws(() => rules.revokeCard(data, who(data, 'i1'), card.id, 'Wrong student', NOW + 2 * DAY), broken(/24 hours/));
  data = rules.revokeCard(data, who(data, 'i1'), card.id, 'Wrong student', NOW);
  assert.equal(rules.pointsOf(data, 's2'), 0);
  assert.equal(data.cards.find((item) => item.id === card.id)?.status, 'revoked');
  assert.equal(data.cases[0].state, 'dropped');
  assert.throws(() => rules.revokeCard(data, who(data, 'a1'), card.id, 'Wrong student', NOW), broken(/no longer active/));
});

test('only the student can appeal, once, within 7 days', () => {
  const data = seed(NOW);
  const reason = 'My bus broke down on the way.';
  assert.throws(() => rules.appealCard(data, who(data, 's2'), 'c10', reason, NOW), broken(/your own/));
  assert.throws(() => rules.appealCard(data, who(data, 's1'), 'c10', 'no', NOW), broken(/a little more/));
  assert.throws(() => rules.appealCard(data, who(data, 's1'), 'c3', reason, NOW), broken(/7 days/));
  const next = rules.appealCard(data, who(data, 's1'), 'c10', reason, NOW);
  assert.throws(() => rules.appealCard(next, who(next, 's1'), 'c10', reason, NOW), broken(/already/));
  assert.equal(rules.pointsOf(next, 's1'), 7, 'points count until the appeal is decided');
});

test('an accepted appeal removes the points, a rejected one keeps them', () => {
  const data = seed(NOW);
  assert.throws(() => rules.decideAppeal(data, who(data, 'i2'), 'c8', true, 'It is a fitness band', NOW), broken(/Only administrators/));
  const yes = rules.decideAppeal(data, who(data, 'a1'), 'c8', true, 'It is a fitness band', NOW);
  assert.equal(rules.pointsOf(yes, 's9'), 0);
  const no = rules.decideAppeal(data, who(data, 'a1'), 'c8', false, 'It was connected to a phone', NOW);
  assert.equal(rules.pointsOf(no, 's9'), 10);
  assert.throws(() => rules.decideAppeal(no, who(no, 'a1'), 'c8', true, 'Changed my mind', NOW), broken(/no open appeal/));
});

test('a hearing is set, then closing the case settles the cards', () => {
  let data = seed(NOW);
  const admin = who(data, 'a1');
  assert.throws(() => rules.scheduleHearing(data, admin, 'case1', NOW - 1, NOW), broken(/future/));
  data = rules.scheduleHearing(data, admin, 'case1', NOW + 3 * DAY, NOW);
  assert.equal(data.cases[0].state, 'scheduled');
  data = rules.closeCase(data, admin, 'case1', 'warning', 'First offence of this kind.', NOW);
  assert.equal(rules.pointsOf(data, 's4'), 0);
  assert.ok(data.cards.filter((card) => card.studentId === 's4').every((card) => card.status === 'settled'));
  assert.throws(() => rules.closeCase(data, admin, 'case1', 'cleared', '', NOW), broken(/already closed/));
});

test('a case waits for an open appeal', () => {
  let { data } = issue(seed(NOW), 's2', 'o8');
  data = rules.appealCard(data, who(data, 's2'), data.cards[0].id, 'I am who I say I am, please check.', NOW);
  assert.throws(() => rules.closeCase(data, who(data, 'a1'), data.cases[0].id, 'warning', '', NOW), broken(/open appeal/));
});

test('people only see their own records', () => {
  const data = seed(NOW);
  assert.ok(rules.cardsFor(data, who(data, 's1')).every((card) => card.studentId === 's1'));
  assert.ok(rules.cardsFor(data, who(data, 'i1')).every((card) => card.issuedBy === 'i1'));
  assert.equal(rules.cardsFor(data, who(data, 'a1')).length, data.cards.length);
  assert.ok(rules.examsFor(data, who(data, 's9')).every((exam) => exam.studentIds.includes('s9')));
});

test('attendance is only for people on duty and students on the list', () => {
  let data = seed(NOW);
  data = rules.setPresent(data, who(data, 'i1'), LIVE_EXAM, 's4', true, NOW);
  assert.equal(data.attendance[LIVE_EXAM].s4, NOW);
  data = rules.setPresent(data, who(data, 'i1'), LIVE_EXAM, 's4', false, NOW);
  assert.equal(data.attendance[LIVE_EXAM].s4, undefined);
  assert.throws(() => rules.setPresent(data, who(data, 's1'), LIVE_EXAM, 's1', true, NOW), broken(/not on duty/));
  assert.throws(() => rules.setPresent(data, who(data, 'i1'), LIVE_EXAM, 's9', true, NOW), broken(/exam list/));
  assert.throws(() => rules.setPresent(data, who(data, 'i1'), 'exam_mgt306', 's1', true, NOW), broken(/not started/));
});

test('new students start at once, new invigilators wait for approval', () => {
  const base = { department: 'Physics' };
  const one = rules.addUser(seed(NOW), { ...base, role: 'student', no: '20259990001', name: 'Test  Person' }, NOW);
  assert.equal(one.user.status, 'active');
  assert.equal(one.user.name, 'Test Person');
  const two = rules.addUser(one.data, { ...base, role: 'invigilator', no: 'sp9001', name: 'Staff Person' }, NOW);
  assert.equal(two.user.status, 'pending');
  assert.equal(two.user.no, 'SP9001');
  assert.throws(() => rules.addUser(two.data, { ...base, role: 'student', no: 'SP9001', name: 'Copy Person' }, NOW), broken(/already has an account/));
  const data = rules.reviewStaff(two.data, who(two.data, 'a1'), two.user.id, true, NOW);
  assert.equal(who(data, two.user.id).status, 'active');
});

test('changing points never changes cards already issued', () => {
  let { data } = issue(seed(NOW), 's2', 'o2');
  data = rules.setOffencePoints(data, who(data, 'a1'), 'o2', 8, NOW);
  assert.equal(rules.pointsOf(data, 's2'), 5);
  assert.equal(issue(data, 's3', 'o2').card.points, 8);
  assert.throws(() => rules.setOffencePoints(data, who(data, 'a1'), 'o2', 0, NOW), broken(/from 1 to 20/));
  assert.throws(() => rules.setOffencePoints(data, who(data, 'i1'), 'o2', 4, NOW), broken(/Only administrators/));
});

test('sample data opened days later still has a running exam and nothing from the future', () => {
  const later = NOW + 12 * DAY + 5 * HOUR;
  const data = refresh(issue(seed(NOW), 's2', 'o2').data, later);
  const live = rules.examOf(data, LIVE_EXAM);
  assert.ok(live && rules.phaseOf(live, later) === 'live');
  assert.ok(data.cards.every((card) => card.issuedAt <= later));
  assert.ok(data.events.every((event) => event.at <= later));
  assert.ok(data.exams.some((exam) => rules.phaseOf(exam, later) === 'upcoming'));
  assert.equal(refresh(data, later), data, 'nothing moves while the exam is running');
});

test('totals add up', () => {
  const data = seed(NOW);
  const totals = rules.overview(data);
  assert.equal(totals.appeals, 1);
  assert.equal(totals.cases, 1);
  assert.equal(totals.waiting, 1);
  assert.equal(Object.values(totals.standings).reduce((a, b) => a + b), 12);
  assert.equal(totals.byOffence.reduce((sum, item) => sum + item.count, 0), data.cards.filter((card) => card.status !== 'revoked').length);
  assert.equal(rules.perDay(data, 30, NOW).reduce((sum, day) => sum + day.count, 0), data.cards.length);
});

test('exams need a future time, a class and a full team', () => {
  const data = seed(NOW);
  const admin = who(data, 'a1');
  const input = { code: 'phy 101', title: 'Mechanics', hall: 'Hall C', start: NOW + DAY, end: NOW + DAY + 2 * HOUR, studentIds: ['s1', 's9'], invigilatorIds: ['i1'], chiefId: 'i3', officerId: 'i4' };
  const { exam } = rules.createExam(data, admin, input, NOW);
  assert.equal(exam.code, 'PHY 101');
  assert.throws(() => rules.createExam(data, who(data, 'i1'), input, NOW), broken(/Only administrators/));
  assert.throws(() => rules.createExam(data, admin, { ...input, start: NOW - 1 }, NOW), broken(/future/));
  assert.throws(() => rules.createExam(data, admin, { ...input, studentIds: [] }, NOW), broken(/one student/));
  assert.throws(() => rules.createExam(data, admin, { ...input, chiefId: 'i1' }, NOW), broken(/one job/));
  assert.throws(() => rules.createExam(data, admin, { ...input, officerId: 'i5' }, NOW), broken(/chief invigilator/));
});

test('each person only receives the records they may see', () => {
  const data = seed(NOW);
  const mine = rules.scope(data, who(data, 's1'));
  assert.ok(mine.cards.length > 0 && mine.cards.every((card) => card.studentId === 's1'));
  assert.ok(mine.users.every((user) => user.id === 's1' || (user.role !== 'student' && user.no === '')));
  assert.ok(mine.exams.every((exam) => exam.studentIds.join() === 's1'));
  assert.deepEqual([mine.cases, mine.sheets], [[], []]);
  assert.ok(Object.values(mine.attendance).every((list) => Object.keys(list).join() === 's1'));
  assert.ok(mine.events.every((event) => event.to.join() === 's1'));
  const staff = rules.scope(data, who(data, 'i1'));
  assert.ok(staff.cards.every((card) => card.issuedBy === 'i1'));
  assert.deepEqual(staff.cases, []);
  const waiting = rules.scope(data, who(data, 'i5'));
  assert.deepEqual([waiting.exams, waiting.cards, waiting.users.map((user) => user.id)], [[], [], ['i5']]);
});
