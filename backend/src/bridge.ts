/**
 * Runs the WhatsApp bridge in a process of its own (whatsapp-bridge.ts). It is unofficial and made by
 * others, so whatever goes wrong in it can't take the shop down, and it gets none of the shop's keys.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Bridge, BridgeNews, StartBridge } from './whatsapp.ts';

/** What the two processes tell each other. */
export type ToBridge = { id: number; number: string; text: string } | 'unlink';
export type FromBridge = BridgeNews | { id: number; result: 'sent' | 'nobody' | 'failed' };

const ANSWER_MS = 60_000;
const LONGEST_WAIT_MS = 5 * 60_000;

/** `folder` keeps the keys of the linked number. Who has them can write as that number. */
export function bridgeIn(
  folder: string,
  {
    script = fileURLToPath(new URL('./whatsapp-bridge.ts', import.meta.url)),
    firstWait = 5000,
  } = {},
): StartBridge {
  return (tell) => {
    let child: ChildProcess;
    let ended = false;
    let wait = firstWait;
    let again: NodeJS.Timeout | undefined;
    let next = 1;
    const answers = new Map<number, (result: 'sent' | 'nobody' | 'failed') => void>();

    function run() {
      child = fork(script, [folder], {
        // Only what a program needs to run: no passwords or keys of the shop.
        env: { PATH: process.env.PATH, NODE_EXTRA_CA_CERTS: process.env.NODE_EXTRA_CA_CERTS },
        execArgv: ['--disable-warning=ExperimentalWarning'],
      });
      child.on('message', (message: FromBridge) => {
        if ('id' in message) {
          answers.get(message.id)?.(message.result);
          return;
        }
        if (message.state === 'open') wait = firstWait;
        if (message.state === 'unlinked') {
          child.once('exit', () => void forget());
          end();
        }
        tell(message);
      });
      child.on('error', (error) => console.error('The WhatsApp bridge:', error.message));
      child.on('exit', (code) => {
        for (const answer of answers.values()) answer('failed');
        if (ended) return;
        console.error(
          `The WhatsApp bridge stopped (${code}). It starts again in ${wait / 1000} s.`,
        );
        tell({ state: 'closed' });
        again = setTimeout(run, wait);
        wait = Math.min(wait * 2, LONGEST_WAIT_MS);
      });
    }
    const forget = () => rm(folder, { recursive: true, force: true }).catch(console.error);
    /** The bridge closes its connection and stops when nobody is there any more. */
    function end() {
      ended = true;
      clearTimeout(again);
      if (child.connected) child.disconnect();
    }
    const say = (message: ToBridge) =>
      new Promise<boolean>((resolve) => {
        if (!child.connected) return resolve(false);
        child.send(message, (error) => resolve(error === null));
      });

    run();
    const bridge: Bridge = {
      async send(number, text) {
        const id = next++;
        const result = await new Promise<'sent' | 'nobody' | 'failed'>((resolve) => {
          const timer = setTimeout(() => resolve('failed'), ANSWER_MS);
          answers.set(id, (answer) => {
            clearTimeout(timer);
            resolve(answer);
          });
          void say({ id, number, text }).then((said) => said || answers.get(id)?.('failed'));
        });
        answers.delete(id);
        if (result === 'failed') throw new Error('The bridge couldn’t send it.');
        return result;
      },
      async unlink() {
        ended = true;
        clearTimeout(again);
        if (await say('unlink')) {
          // It says goodbye to WhatsApp and stops.
          await new Promise<void>((resolve) => {
            const timer = setTimeout(() => {
              child.kill();
              resolve();
            }, 15_000);
            child.once('exit', () => {
              clearTimeout(timer);
              resolve();
            });
          });
        }
        await forget();
      },
      stop: end,
    };
    return bridge;
  };
}
