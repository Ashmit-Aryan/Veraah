/** Stands in for whatsapp-bridge.ts in whatsapp.test.ts: it links at once and sends nothing. */
import type { FromBridge, ToBridge } from '../src/bridge.ts';

const say = (message: FromBridge) => process.send!(message);
process.on('disconnect', () => process.exit(0));
process.on('message', (message: ToBridge) => {
  if (message === 'unlink') process.exit(0);
  if (message.text === 'crash') process.exit(1);
  say({ id: message.id, result: message.text === 'nobody' ? 'nobody' : 'sent' });
});
say({ state: 'open', number: process.env.SECRET_FOR_TEST ?? 'no secret' });
