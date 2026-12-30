export type Role = 'student' | 'invigilator' | 'admin';

export type User = {
  id: string;
  /** Registration number for students, staff number for everyone else. */
  no: string;
  name: string;
  role: Role;
  department: string;
  level?: string;
  /** New invigilators wait for an administrator before they can issue cards. */
  status: 'active' | 'pending';
  /** Sample accounts open with one tap and have no password. */
  sample?: boolean;
  /** A forgotten password: asked by the person, then approved by an administrator. */
  reset?: 'asked' | 'approved';
};

export type Offence = { id: string; title: string; hint: string; points: number };

export type Exam = {
  id: string;
  code: string;
  title: string;
  hall: string;
  start: number;
  end: number;
  studentIds: string[];
  invigilatorIds: string[];
  chiefId: string;
  officerId: string;
};

export type Signer = 'invigilator' | 'chief' | 'officer';
/** `path` is SVG path data drawn on a 300 x 130 pad. */
export type Signature = { as: Signer; userId: string; path: string };

export type Appeal = {
  reason: string;
  at: number;
  state: 'open' | 'accepted' | 'rejected';
  decidedBy?: string;
  decidedAt?: number;
  note?: string;
};

export type Card = {
  id: string;
  ref: string;
  studentId: string;
  examId: string;
  offenceId: string;
  /** Title and points are copied, so later price changes never rewrite history. */
  offence: string;
  points: number;
  note: string;
  photo?: string;
  issuedBy: string;
  issuedAt: number;
  signatures: Signature[];
  /** Only active cards count. Settled cards were dealt with at a hearing. */
  status: 'active' | 'revoked' | 'settled';
  revoked?: { by: string; at: number; reason: string };
  appeal?: Appeal;
};

export type Outcome = 'cleared' | 'warning' | 'suspended';

export type Case = {
  id: string;
  studentId: string;
  openedAt: number;
  points: number;
  state: 'open' | 'scheduled' | 'closed' | 'dropped';
  hearingAt?: number;
  outcome?: Outcome;
  note?: string;
  closedAt?: number;
};

export type Sheet = { id: string; examId: string; name: string; takenBy: string; at: number; uri: string };

export type Notice = { id: string; title: string; body: string; at: number; by: string };

export type EventKind = 'issued' | 'revoked' | 'appeal' | 'decision' | 'case' | 'staff' | 'offence';

export type Event = {
  id: string;
  at: number;
  kind: EventKind;
  title: string;
  body: string;
  by: string;
  /** People who see this in their notifications. */
  to: string[];
  cardId?: string;
  caseId?: string;
};

/** Everything one school has on record. */
export type Data = {
  users: User[];
  offences: Offence[];
  exams: Exam[];
  cards: Card[];
  cases: Case[];
  sheets: Sheet[];
  /** exam id -> student id -> time they were checked in */
  attendance: Record<string, Record<string, number>>;
  notices: Notice[];
  events: Event[];
  /** user id -> last time they opened notifications */
  seen: Record<string, number>;
};
