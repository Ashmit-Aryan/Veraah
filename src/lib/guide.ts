/** The 12-step apply and remove guide. It says the same as the printed card in the box. */
import type { GuideStep } from '@/lib/sizing';

export const APPLY_STEPS: GuideStep[] = [
  {
    title: 'Buff and push back',
    text: 'Gently buff the surface of each nail, then push back your cuticles with the cuticle pusher.',
    image: '/illustrations/apply/step-01-buff.svg',
  },
  {
    title: 'Wipe',
    text: 'Wipe each nail with an alcohol pad and let it dry. Oil on the nail is the main reason a set lifts.',
    image: '/illustrations/apply/step-02-wipe.svg',
  },
  {
    title: 'Size',
    text: 'Dry-fit every press-on before you stick anything. Match each one to a finger, and keep them in order.',
    image: '/illustrations/apply/step-03-size.svg',
  },
  {
    title: 'Add tabs or glue',
    text: 'Put a sticky tab on your nail, or a thin, even layer of nail glue for longer wear.',
    image: '/illustrations/apply/step-04-tabs.svg',
  },
  {
    title: 'Place',
    text: 'Place the press-on at the base of your nail at a 45° angle, then lower it flat towards the tip.',
    image: '/illustrations/apply/step-05-press.svg',
  },
  {
    title: 'Press',
    text: 'Press down gently and hold for 30 seconds. Keep your hands dry for the first 2 hours.',
    image: '/illustrations/apply/step-06-hold.svg',
  },
];

export const REMOVE_STEPS: GuideStep[] = [
  {
    title: 'Soak',
    text: 'Soak your nails in warm, soapy water with a little oil for 10 to 15 minutes.',
    image: '/illustrations/remove/step-01-soak.svg',
  },
  {
    title: 'Lift',
    text: 'Gently lift each press-on with the cuticle pusher. Do not force it: soak a little longer instead.',
    image: '/illustrations/remove/step-02-lift.svg',
  },
  {
    title: 'Wipe your nails',
    text: 'Wipe your own nails clean with an alcohol pad.',
    image: '/illustrations/remove/step-04-wipe.svg',
  },
  {
    title: 'File the back',
    text: 'Gently file the back of each press-on to take off the old tab or glue.',
    image: '/illustrations/apply/step-01-buff.svg',
  },
  {
    title: 'Wipe the back',
    text: 'Wipe the back of each press-on with an alcohol pad and let it dry.',
    image: '/illustrations/remove/step-05-clean.svg',
  },
  {
    title: 'Store',
    text: 'Put the press-ons back in their box, flat and dry, ready for the next time.',
    image: '/illustrations/remove/step-06-store.svg',
  },
];

/** The care cycle for one set, from wearing it to wearing it again. */
export const CARE_STEPS: GuideStep[] = [
  {
    title: 'While you wear them',
    text: 'Wear gloves for long washing-up, keep your hands moisturised and give your cuticles a drop of oil each evening.',
    image: '/illustrations/care/daily.svg',
  },
  {
    title: 'After you take them off',
    text: 'Gently file the old tab or glue off the back of each press-on, wipe it with an alcohol pad and let it dry.',
    image: '/illustrations/care/clean.svg',
  },
  {
    title: 'Between wears',
    text: 'Keep the set flat and dry in its box, in finger order, away from heat and direct sunlight.',
    image: '/illustrations/care/store.svg',
  },
  {
    title: 'Next time',
    text: 'Prep your nails as on day one and use fresh tabs or glue. Old adhesive never holds twice.',
    image: '/illustrations/care/reapply.svg',
  },
];
