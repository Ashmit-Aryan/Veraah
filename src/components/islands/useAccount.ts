/** Who is signed in, for the account pages. The backend knows; nothing about it is kept here. */
import { useEffect } from 'react';
import { getMe, messageOf, signOut as endSession } from '@/lib/api';
import { loginUrlFor } from '@/lib/redirect';
import { showToast } from '@/stores/ui';
import { useLoad } from './useLoad';

let signingOut = false;

/** Sign out and go to the home page (not the sign-in page the gate would otherwise pick). */
export async function signOut(): Promise<void> {
  try {
    await endSession();
  } catch (error) {
    showToast(`You’re still signed in. ${messageOf(error)}`, 'error');
    return;
  }
  signingOut = true;
  window.location.assign('/');
}

/** `data` is the signed-in person. A signed-out visitor is sent to sign in, then back here. */
export function useAccountUser() {
  const me = useLoad('me', getMe);
  const signedOut = me.data === null;
  useEffect(() => {
    if (signedOut && !signingOut) {
      window.location.replace(loginUrlFor(window.location.pathname + window.location.search));
    }
  }, [signedOut]);
  // The Back button can bring this page back as it was, after signing out on a shared device.
  useEffect(() => {
    const checkAgain = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', checkAgain);
    return () => window.removeEventListener('pageshow', checkAgain);
  }, []);
  return me;
}
