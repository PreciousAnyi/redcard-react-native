import type { Data } from '../../shared/types.ts';
import type { Query, Row } from './db.ts';

/** How each list in `Data` is stored. Times are milliseconds in the app and timestamps in the database. */
type Kind = 'plain' | 'time' | 'json';
type Table = { name: string; columns: Record<string, [column: string, kind: Kind]> };
const plain = (...columns: string[]): Table['columns'] => Object.fromEntries(columns.map((column) => [column.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase()), [column, 'plain']]));

const LISTS = {
  users: { name: 'users', columns: plain('id', 'no', 'name', 'role', 'department', 'level', 'status', 'sample', 'reset') },
  offences: { name: 'offences', columns: plain('id', 'title', 'hint', 'points') },
  exams: { name: 'exams', columns: { ...plain('id', 'code', 'title', 'hall', 'student_ids', 'invigilator_ids', 'chief_id', 'officer_id'), start: ['starts_at', 'time'], end: ['ends_at', 'time'] } },
  cards: { name: 'cards', columns: { ...plain('id', 'ref', 'student_id', 'exam_id', 'offence_id', 'offence', 'points', 'note', 'photo', 'issued_by', 'status'), issuedAt: ['issued_at', 'time'], signatures: ['signatures', 'json'], revoked: ['revoked', 'json'], appeal: ['appeal', 'json'] } },
  cases: { name: 'cases', columns: { ...plain('id', 'student_id', 'points', 'state', 'outcome', 'note'), openedAt: ['opened_at', 'time'], hearingAt: ['hearing_at', 'time'], closedAt: ['closed_at', 'time'] } },
  sheets: { name: 'sheets', columns: { ...plain('id', 'exam_id', 'name', 'taken_by', 'uri'), at: ['at', 'time'] } },
  notices: { name: 'notices', columns: { ...plain('id', 'title', 'body'), at: ['at', 'time'], by: ['by_id', 'plain'] } },
  events: { name: 'events', columns: { ...plain('id', 'kind', 'title', 'body', 'card_id', 'case_id'), at: ['at', 'time'], by: ['by_id', 'plain'], to: ['to_ids', 'plain'] } },
} satisfies Record<string, Table>;
type ListName = keyof typeof LISTS;
const NAMES = Object.keys(LISTS) as ListName[];
const ORDER: Partial<Record<ListName, string>> = { users: 'id', offences: 'position', exams: 'starts_at', cards: 'issued_at desc, id', cases: 'opened_at desc, id', sheets: 'at desc', notices: 'at desc', events: 'at desc, id' };

const read = (table: Table, row: Row): Row => {
  const item: Row = {};
  for (const [key, [column, kind]] of Object.entries(table.columns)) {
    const value = row[column];
    // Empty columns are left out, as the app's types expect.
    if (value !== null && value !== undefined && !(column === 'sample' && !value)) item[key] = kind === 'time' ? new Date(value).getTime() : value;
  }
  return item;
};

export async function loadData(q: Query, school: string): Promise<Data> {
  const data: Row = {};
  for (const name of NAMES) data[name] = (await q(`select * from ${LISTS[name].name} where school_id = $1 order by ${ORDER[name]}`, [school])).map((row) => read(LISTS[name], row));
  const attendance: Data['attendance'] = {};
  for (const row of await q('select exam_id, student_id, at from attendance where school_id = $1', [school])) (attendance[row.exam_id] ??= {})[row.student_id] = new Date(row.at).getTime();
  const seen = Object.fromEntries((await q('select user_id, at from seen where school_id = $1', [school])).map((row) => [row.user_id, new Date(row.at).getTime()]));
  return { ...data, attendance, seen } as Data;
}

/**
 * Writes only what changed. The rules never edit a record in place, so an item that is still the
 * same object has not changed.
 */
export async function saveData(q: Query, school: string, before: Data | null, after: Data): Promise<void> {
  const removed: [string, string[]][] = [];
  for (const name of NAMES) {
    const table: Table = LISTS[name];
    const old = new Map((before?.[name] ?? []).map((item) => [item.id, item as object]));
    const columns = Object.entries(table.columns);
    const position = name === 'offences';
    const names = ['school_id', ...columns.map(([, [column]]) => column), ...(position ? ['position'] : [])];
    const updates = names.filter((column) => column !== 'school_id' && column !== 'id').map((column) => `${column} = excluded.${column}`);
    const sql = `insert into ${table.name} (${names.join(', ')}) values (${names.map((_, index) => `$${index + 1}`).join(', ')}) on conflict (school_id, id) do update set ${updates.join(', ')}`;
    for (const [index, item] of (after[name] as Row[]).entries()) {
      const same = old.get(item.id) === item;
      old.delete(item.id);
      if (same) continue;
      const values = columns.map(([key, [column, kind]]) => {
        const value = item[key];
        if (column === 'sample') return !!value;
        if (value === undefined || value === null) return null;
        return kind === 'time' ? new Date(value) : kind === 'json' ? JSON.stringify(value) : value;
      });
      await q(sql, [school, ...values, ...(position ? [index] : [])]);
    }
    if (old.size) removed.push([table.name, [...old.keys()]]);
  }
  for (const [table, ids] of removed.reverse()) await q(`delete from ${table} where school_id = $1 and id = any($2::text[])`, [school, ids]);
  for (const examId of new Set([...Object.keys(before?.attendance ?? {}), ...Object.keys(after.attendance)])) {
    const old = before?.attendance[examId];
    const list = after.attendance[examId];
    if (old === list) continue;
    for (const [student, at] of Object.entries(list ?? {})) if (old?.[student] !== at) await q('insert into attendance (school_id, exam_id, student_id, at) values ($1, $2, $3, $4) on conflict (school_id, exam_id, student_id) do update set at = excluded.at', [school, examId, student, new Date(at)]);
    const gone = Object.keys(old ?? {}).filter((student) => !list?.[student]);
    if (gone.length) await q('delete from attendance where school_id = $1 and exam_id = $2 and student_id = any($3::text[])', [school, examId, gone]);
  }
  for (const [user, at] of Object.entries(after.seen)) if (before?.seen[user] !== at) await q('insert into seen (school_id, user_id, at) values ($1, $2, $3) on conflict (school_id, user_id) do update set at = excluded.at', [school, user, new Date(at)]);
}
