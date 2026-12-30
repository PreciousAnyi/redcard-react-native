import type { Card, Data, Event, Exam, Signature, Signer, User } from './types.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The exam that is always running, so there is something to do whenever the demo is opened. */
export const LIVE_EXAM = 'exam_imt313';

// Made-up people at a made-up university.
const student = (id: string, no: string, name: string, department: string, level: string): User => ({ id, no, name, role: 'student', department, level, status: 'active', sample: true });
const staff = (id: string, no: string, name: string, department: string, role: 'invigilator' | 'admin' = 'invigilator', status: 'active' | 'pending' = 'active'): User => ({ id, no, name, role, department, status, sample: true });

const IMT = 'Information Management';
const students: User[] = [
  student('s1', '20231129274', 'Chidera Obiora', IMT, '300 level'),
  student('s2', '20231129301', 'Tomiwa Adesanya', IMT, '300 level'),
  student('s3', '20231129318', 'Halima Danjuma', IMT, '300 level'),
  student('s4', '20231129340', 'Ebuka Nwafor', IMT, '300 level'),
  student('s5', '20231129356', 'Osarume Igbinedo', IMT, '300 level'),
  student('s6', '20231129377', 'Yetunde Falana', IMT, '300 level'),
  student('s7', '20231129402', 'Kelechi Amaefule', IMT, '300 level'),
  student('s8', '20231129415', 'Bashir Lawanson', IMT, '300 level'),
  student('s9', '20241130118', 'Nkem Uzodike', 'Computer Science', '200 level'),
  student('s10', '20241130126', 'Ruth Akpabot', 'Computer Science', '200 level'),
  student('s11', '20241130144', 'Dayo Olorunsola', 'Computer Science', '200 level'),
  student('s12', '20241130159', 'Maryam Sulebanu', 'Computer Science', '200 level'),
];
const team: User[] = [
  staff('i1', 'SP2041', 'Ngozi Eberechi', IMT),
  staff('i2', 'SP2077', 'Femi Alabison', 'Computer Science'),
  staff('i3', 'SP1865', 'Grace Ekanemede', 'Mathematics'),
  staff('i4', 'SP2110', 'Musa Tankolo', 'Engineering'),
  staff('i6', 'SP2133', 'Peter Okonedo', 'Engineering'),
  staff('i5', 'SP2204', 'Amara Ikwuemesi', 'Languages', 'invigilator', 'pending'),
  staff('a1', 'SP1002', 'Bola Adeyinkara', 'Exams Office', 'admin'),
];
const imt = students.slice(0, 8).map((user) => user.id);
const csc = students.slice(8).map((user) => user.id);
const all = [...imt, ...csc];

const offences = [
  { id: 'o1', title: 'Coming late to exam', hint: 'More than 30 minutes after the start', points: 2 },
  { id: 'o2', title: 'Talking in exam hall', hint: 'Speaking to another student after a warning', points: 5 },
  { id: 'o3', title: 'Refusing instructions', hint: 'Not moving seat, not stopping when told', points: 5 },
  { id: 'o4', title: 'Carrying electronic gadgets', hint: 'Phone, smart watch or earpiece in the hall', points: 10 },
  { id: 'o5', title: 'Copying from another student', hint: 'Looking at or swapping answer sheets', points: 10 },
  { id: 'o6', title: 'Bringing in prepared notes', hint: 'Written or printed material, on paper or skin', points: 15 },
  { id: 'o7', title: 'Sorting of courses', hint: 'Offering money or favours for a grade', points: 15 },
  { id: 'o8', title: 'Impersonation', hint: 'Writing for someone else, or sending someone', points: 20 },
];

const SCRIBBLES: Record<Signer, string> = {
  invigilator: 'M42 82 C58 30 76 28 74 66 C72 98 60 104 66 78 C76 40 100 44 98 72 C96 92 110 90 118 70 C126 52 138 58 134 76 C132 90 148 88 158 72 C170 52 184 62 178 78 C174 90 206 84 246 62',
  chief: 'M50 40 C44 70 46 92 52 100 M50 44 C92 24 108 58 60 68 C96 70 112 96 142 72 C156 60 160 52 152 74 C148 92 172 84 182 66 C190 54 198 74 190 84 C214 80 236 74 258 78',
  officer: 'M60 96 C80 20 98 22 96 60 C94 92 82 88 92 70 C110 46 126 60 120 80 C140 48 156 54 148 82 C168 58 186 50 180 80 C200 62 222 66 240 54 M70 104 L232 94',
};
export const sampleSignature = (as: Signer): string => SCRIBBLES[as];
const signed = (exam: Exam, by: string): Signature[] => [
  { as: 'invigilator', userId: by, path: SCRIBBLES.invigilator },
  { as: 'chief', userId: exam.chiefId, path: SCRIBBLES.chief },
  { as: 'officer', userId: exam.officerId, path: SCRIBBLES.officer },
];

export function seed(now: number): Data {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const at = (days: number, hour: number): number => new Date(midnight).setDate(new Date(midnight).getDate() + days) + hour * HOUR;
  const live = Math.floor(now / (HOUR / 2)) * (HOUR / 2) - HOUR;
  const exam = (id: string, code: string, title: string, hall: string, start: number, hours: number, studentIds: string[], invigilatorIds: string[]): Exam => ({ id, code, title, hall, start, end: start + hours * HOUR, studentIds, invigilatorIds, chiefId: 'i3', officerId: 'i4' });
  const exams: Exam[] = [
    exam('exam_gst102', 'GST 102', 'Use of English II', 'Lagoon Hall A', at(-24, 9), 2, all, ['i1', 'i2']),
    exam('exam_mth101', 'MTH 101', 'Elementary Mathematics', 'Lagoon Hall B', at(-9, 9), 3, all, ['i1', 'i2']),
    exam('exam_imt301', 'IMT 301', 'Records Management', 'Block C, Room 12', at(-5, 14), 2, imt, ['i1']),
    exam('exam_csc201', 'CSC 201', 'Programming in C', 'ICT Centre', at(-3, 9), 3, csc, ['i2']),
    exam(LIVE_EXAM, 'IMT 313', 'Database Systems', 'Lagoon Hall A', live, 3, imt, ['i1', 'i2']),
    exam('exam_mgt306', 'MGT 306', 'Project Management', 'Block C, Room 4', at(2, 14), 3, imt, ['i1']),
    exam('exam_csc205', 'CSC 205', 'Data Structures', 'ICT Centre', at(4, 9), 3, csc, ['i2']),
    exam('exam_eng103', 'ENG 103', 'Technical Writing', 'Lagoon Hall B', at(8, 9), 3, all, ['i1', 'i2']),
    exam('exam_imt315', 'IMT 315', 'Systems Analysis', 'Lagoon Hall A', at(33, 9), 3, imt, ['i1']),
  ];
  const find = (id: string): Exam => exams.find((item) => item.id === id) as Exam;
  let number = 40;
  const card = (id: string, examId: string, studentId: string, offenceId: string, by: string, after: number, note: string, more: Partial<Card> = {}): Card => {
    const offence = offences.find((item) => item.id === offenceId) as (typeof offences)[number];
    number += 1;
    return { id, ref: `RC-${String(number).padStart(4, '0')}`, studentId, examId, offenceId, offence: offence.title, points: offence.points, note, issuedBy: by, issuedAt: find(examId).start + after * 60_000, signatures: signed(find(examId), by), status: 'active', ...more };
  };
  const cards: Card[] = [
    card('c1', 'exam_gst102', 's4', 'o4', 'i1', 48, 'Phone in left pocket, switched on.'),
    card('c2', 'exam_gst102', 's10', 'o1', 'i2', 41, 'Arrived 41 minutes late.'),
    card('c3', 'exam_mth101', 's1', 'o2', 'i1', 72, 'Warned once before the card.'),
    card('c4', 'exam_mth101', 's7', 'o5', 'i1', 95, 'Swapped rough sheets with the next seat.'),
    card('c5', 'exam_mth101', 's11', 'o2', 'i2', 60, 'Kept talking after two warnings.', { status: 'revoked', revoked: { by: 'i2', at: find('exam_mth101').start + 3 * HOUR, reason: 'Wrong student. The voice came from the row behind.' } }),
    card('c6', 'exam_imt301', 's4', 'o6', 'i1', 30, 'Folded notes under the answer sheet.'),
    card('c7', 'exam_imt301', 's3', 'o1', 'i1', 35, 'Arrived 35 minutes late.'),
    card('c8', 'exam_csc201', 's9', 'o4', 'i2', 25, 'Smart watch, connected to a phone.', { appeal: { reason: 'It is a plain fitness band. It cannot show messages, and I offered to hand it over.', at: at(-2, 11), state: 'open' } }),
    card('c9', 'exam_csc201', 's12', 'o5', 'i2', 110, 'Same wrong answers as the next seat, seen looking across.'),
    card('c10', LIVE_EXAM, 's1', 'o1', 'i1', 33, 'Arrived 33 minutes late.'),
  ];
  const opened = cards[5].issuedAt;
  const event = (id: string, when: number, kind: Event['kind'], by: string, to: string[], title: string, body: string, link: Partial<Event> = {}): Event => ({ id, at: when, kind, by, to, title, body, ...link });
  const issued = cards.map((item): Event => event(`e_${item.id}`, item.issuedAt, 'issued', item.issuedBy, [item.studentId], `${item.points} points: ${item.offence}`, `You received a card in ${find(item.examId).code}. You have 7 days to appeal.`, { cardId: item.id }));
  return {
    users: [...students, ...team],
    offences,
    exams,
    cards,
    cases: [{ id: 'case1', studentId: 's4', openedAt: opened, points: 25, state: 'open' }],
    sheets: [{ id: 'sheet1', examId: 'exam_imt301', name: 'IMT 301 attendance', takenBy: 'i1', at: find('exam_imt301').start + HOUR, uri: 'sample' }],
    attendance: {
      exam_gst102: Object.fromEntries(all.map((id) => [id, at(-24, 9)])),
      exam_mth101: Object.fromEntries(all.filter((id) => id !== 's6').map((id) => [id, at(-9, 9)])),
      exam_imt301: Object.fromEntries(imt.map((id) => [id, at(-5, 14)])),
      exam_csc201: Object.fromEntries(csc.map((id) => [id, at(-3, 9)])),
      [LIVE_EXAM]: Object.fromEntries(['s1', 's2', 's3', 's5'].map((id) => [id, live + 5 * 60_000])),
    },
    events: [
      event('e_case', opened, 'case', 'i1', ['a1'], 'New committee case', 'Ebuka Nwafor has reached 25 points.', { caseId: 'case1' }),
      event('e_case2', opened, 'case', 'i1', ['s4'], 'Your case is with the committee', 'You have reached 25 points. You will be told the hearing date here.', { caseId: 'case1' }),
      event('e_appeal', at(-2, 11), 'appeal', 's9', ['a1'], 'Appeal on RC-0048', 'Nkem Uzodike: It is a plain fitness band. It cannot show messages, and I offered to hand it over.', { cardId: 'c8' }),
      event('e_revoke', find('exam_mth101').start + 3 * HOUR, 'revoked', 'i2', ['s11'], 'RC-0045 revoked', '5 points removed. Reason: Wrong student. The voice came from the row behind.', { cardId: 'c5' }),
      event('e_staff', at(-1, 10), 'staff', 'i5', ['a1'], 'New invigilator', 'Amara Ikwuemesi (SP2204) is waiting for approval.'),
      event('e_duty', live - HOUR, 'staff', 'a1', ['i1', 'i2'], 'You are on duty today', 'IMT 313, Database Systems, in Lagoon Hall A.'),
      ...issued,
    ].sort((a, b) => b.at - a.at),
    notices: [
      { id: 'n1', title: 'New rule: phones stay outside the hall', body: 'From this semester, phones, smart watches and earpieces must be left at the entrance desk.\n\nEach device gets a numbered tag. Collect it with the same tag when you leave.\n\nA device found inside the hall is a 10-point card, even if it is switched off.', at: at(-1, 9), by: 'a1' },
      { id: 'n2', title: 'Second semester timetable is out', body: 'The timetable is now in the Exams tab. Check your hall and your start time early.\n\nTell the Exams Office about any clash at least five days before the paper.', at: at(-6, 12), by: 'a1' },
      { id: 'n3', title: 'You can now appeal in the app', body: 'Open the card, choose Appeal, and say what happened. You have 7 days.\n\nThe points stay on your record until the Exams Office decides. If your appeal is accepted they are removed at once.', at: at(-15, 10), by: 'a1' },
    ],
    seen: {},
  };
}

/**
 * Moves saved sample data forward so it still makes sense days later: everything shifts by whole
 * days, and the running exam (with its cards) moves to the current time once it is over.
 */
export function refresh(data: Data, now: number): Data {
  const live = data.exams.find((exam) => exam.id === LIVE_EXAM);
  if (!live || now <= live.end) return data;
  const target = Math.floor(now / (HOUR / 2)) * (HOUR / 2) - HOUR;
  const jump = target - live.start;
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(live.start).setHours(0, 0, 0, 0)) / DAY) * DAY;
  const liveCards = new Set(data.cards.filter((card) => card.examId === LIVE_EXAM).map((card) => card.id));
  const move = (time: number, isLive = false): number => (time > now ? time + days : Math.min(now, time + (isLive ? jump : days)));
  return {
    ...data,
    exams: data.exams.map((exam) => { const by = exam.id === LIVE_EXAM ? jump : days; return { ...exam, start: exam.start + by, end: exam.end + by }; }),
    cards: data.cards.map((card) => {
      const on = card.examId === LIVE_EXAM;
      return {
        ...card,
        issuedAt: move(card.issuedAt, on),
        revoked: card.revoked && { ...card.revoked, at: move(card.revoked.at, on) },
        appeal: card.appeal && { ...card.appeal, at: move(card.appeal.at, on), decidedAt: card.appeal.decidedAt && move(card.appeal.decidedAt, on) },
      };
    }),
    cases: data.cases.map((item) => ({ ...item, openedAt: move(item.openedAt), closedAt: item.closedAt && move(item.closedAt), hearingAt: item.hearingAt && item.hearingAt + days })),
    sheets: data.sheets.map((sheet) => ({ ...sheet, at: move(sheet.at, sheet.examId === LIVE_EXAM) })),
    attendance: Object.fromEntries(Object.entries(data.attendance).map(([id, list]) => [id, Object.fromEntries(Object.entries(list).map(([who, time]) => [who, move(time, id === LIVE_EXAM)]))])),
    events: data.events.map((event) => ({ ...event, at: move(event.at, !!event.cardId && liveCards.has(event.cardId)) })),
    notices: data.notices.map((notice) => ({ ...notice, at: move(notice.at) })),
    seen: Object.fromEntries(Object.entries(data.seen).map(([id, time]) => [id, move(time)])),
  };
}
