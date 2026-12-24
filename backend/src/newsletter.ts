/** The newsletter: who signed up, and the letters the owner writes to them. email.ts sends them. */
import { z } from 'zod';
import { newsletterInputSchema, type AdminLetter } from '@/lib/schemas';
import { all, one, run, tx, type Db } from './db.ts';
import { MAX_ATTEMPTS } from './email.ts';
import { HttpError } from './http.ts';

/* Who gets it -------------------------------------------------------------------------------- */

/** The token is for the link at the end of each letter. It only stops the newsletter. */
export function subscribe(db: Db, input: unknown) {
  const { email } = newsletterInputSchema.parse(input);
  run(
    db,
    `INSERT INTO newsletter (email, created_at, token) VALUES (?, ?, lower(hex(randomblob(16))))
     ON CONFLICT DO NOTHING`,
    email.toLowerCase(),
    new Date().toISOString(),
  );
  return { message: `You’re on the list. We’ll write to ${email}.` };
}

/** The same answer for a link that was used before: that person is off the list too. */
export function unsubscribe(db: Db, input: unknown) {
  const { token } = z.object({ token: z.string() }).parse(input);
  if (!/^[0-9a-f]{32}$/.test(token)) {
    // Cut short by a mail program: "you're off the list" would not be true.
    throw new HttpError(
      400,
      'This link is not complete. Open it again from the email, or write to us and we take you off the list.',
    );
  }
  run(db, 'DELETE FROM newsletter WHERE token = ?', token);
  return { message: 'You’re off the list. We won’t send you the newsletter again.' };
}

export const allSubscribers = (db: Db) =>
  all<{ email: string; createdAt: string }>(
    db,
    'SELECT email, created_at AS createdAt FROM newsletter ORDER BY created_at DESC',
  );

/** For someone who asks by email or phone. */
export function removeSubscriber(db: Db, input: unknown) {
  const { email } = z.object({ email: z.string() }).parse(input);
  if (!run(db, 'DELETE FROM newsletter WHERE email = ?', email)) {
    throw new HttpError(404, 'This address is not on the list.');
  }
  return { ok: true };
}

/* Letters ------------------------------------------------------------------------------------ */

const letterInputSchema = z.object({
  subject: z.string().trim().min(2, 'Enter a subject').max(150, 'Keep it to 150 characters'),
  text: z.string().trim().min(1, 'Write the text first').max(30_000, 'This is too long'),
});

/** Newest first, with how far each one got. Someone who left the list is no longer counted. */
export const allLetters = (db: Db) =>
  all<AdminLetter>(
    db,
    `SELECT l.id, l.subject, l.text, l.created_at AS createdAt, l.started_at AS startedAt,
       count(s.sent_at) AS sent,
       count(*) FILTER (WHERE s.sent_at IS NULL AND s.attempts < ?1) AS waiting,
       count(*) FILTER (WHERE s.sent_at IS NULL AND s.attempts >= ?1) AS failed
     FROM letters l LEFT JOIN letter_sends s ON s.letter_id = l.id
     GROUP BY l.id ORDER BY l.id DESC`,
    MAX_ATTEMPTS,
  );

const letterById = (db: Db, id: string | number) => {
  const letter = allLetters(db).find((l) => l.id === Number(id));
  if (!letter) throw new HttpError(404, 'No such newsletter.');
  return letter;
};

function draftById(db: Db, id: string) {
  const letter = letterById(db, id);
  if (letter.startedAt) throw new HttpError(409, 'This newsletter was already sent.');
  return letter;
}

export function createLetter(db: Db, input: unknown) {
  const { subject, text } = letterInputSchema.parse(input);
  const { id } = one<{ id: number }>(
    db,
    'INSERT INTO letters (created_at, subject, text) VALUES (?, ?, ?) RETURNING id',
    new Date().toISOString(),
    subject,
    text,
  )!;
  return letterById(db, id);
}

export function updateLetter(db: Db, id: string, input: unknown) {
  const { subject, text } = letterInputSchema.parse(input);
  const letter = draftById(db, id);
  run(db, 'UPDATE letters SET subject = ?, text = ? WHERE id = ?', subject, text, letter.id);
  return letterById(db, id);
}

export function deleteLetter(db: Db, id: string) {
  run(db, 'DELETE FROM letters WHERE id = ?', draftById(db, id).id);
  return { ok: true };
}

/** Queues it for everyone on the list now. Only once, so pressing Send twice can't write twice. */
export function sendLetter(db: Db, id: string, emailWorks: boolean) {
  if (!emailWorks) {
    // Waiting would send it by surprise on the day that email is set up.
    throw new HttpError(409, 'Email is not set up yet: SMTP_URL in backend/.env is empty.');
  }
  return tx(db, () => {
    const letter = draftById(db, id);
    const people = run(
      db,
      'INSERT INTO letter_sends (letter_id, email) SELECT ?, email FROM newsletter ORDER BY created_at',
      letter.id,
    );
    if (!people) throw new HttpError(409, 'Nobody has signed up yet.');
    run(db, 'UPDATE letters SET started_at = ? WHERE id = ?', new Date().toISOString(), letter.id);
    return letterById(db, id);
  });
}

/** Whoever is still waiting doesn't get it. */
export function stopLetter(db: Db, id: string) {
  const letter = letterById(db, id);
  run(db, 'DELETE FROM letter_sends WHERE letter_id = ? AND sent_at IS NULL', letter.id);
  return letterById(db, id);
}
