/** Deletes what the shop has kept long enough. The privacy policy promises the same times. */
import { storeConfig } from '@/data/store-config';
import { run, tx, type Db } from './db.ts';

const { orderYears, messageYears } = storeConfig.policies.keep;

/** How many of each were deleted, for good. Accounts, reviews and the newsletter list stay. */
export function deleteOld(db: Db, now = new Date()) {
  const yearsAgo = (years: number) => {
    const date = new Date(now);
    date.setUTCFullYear(date.getUTCFullYear() - years);
    return date.toISOString();
  };
  const orders = yearsAgo(orderYears);
  const messages = yearsAgo(messageYears);
  return tx(db, () => {
    const deleted = {
      orders: run(db, 'DELETE FROM orders WHERE created_at < ?', orders),
      messages: run(db, 'DELETE FROM messages WHERE created_at < ?', messages),
      // One the customer accepted is a sale, and this is the only record of it.
      'custom requests': run(
        db,
        "DELETE FROM custom_requests WHERE created_at < CASE status WHEN 'accepted' THEN ? ELSE ? END",
        orders,
        messages,
      ),
      emails: run(db, 'DELETE FROM outbox WHERE created_at < ?', messages),
    };
    run(db, 'DELETE FROM customer_notes WHERE email NOT IN (SELECT email FROM orders)');
    return deleted;
  });
}

/** Now and once a day. Returns how to stop. */
export function startDeletingOld(db: Db): () => void {
  const tidy = () => {
    try {
      const counts = Object.entries(deleteOld(db)).filter(([, count]) => count > 0);
      if (counts.length > 0) {
        console.log(
          `Deleted what is too old: ${counts.map(([what, n]) => `${n} ${what}`).join(', ')}.`,
        );
      }
    } catch (error) {
      console.error('Old records were not deleted; trying again tomorrow.', error);
    }
  };
  tidy();
  const timer = setInterval(tidy, 24 * 3_600_000);
  timer.unref();
  return () => clearInterval(timer);
}
