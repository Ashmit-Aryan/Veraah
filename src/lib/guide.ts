import type { GuideStep } from '@/lib/sizing';

/**
 * The 12-step apply and remove guide. It says the same as the printed card in the box, in the same
 * order, and each picture is cut out of that card (src/assets/brand/instruction-card.png).
 */
export const APPLY_STEPS: GuideStep[] = [
  {
    title: 'Buff',
    text: 'Gently buff the surface of each nail, so the press-on has something to hold on to.',
    image: '/illustrations/apply/step-1-buff.webp',
  },
  {
    title: 'Push back cuticles',
    text: 'Gently push back your cuticles with the cuticle pusher.',
    image: '/illustrations/apply/step-2-push-back.webp',
  },
  {
    title: 'Wipe',
    text: 'Wipe each nail with an alcohol pad and let it dry. Oil on the nail is the main reason a set lifts.',
    image: '/illustrations/apply/step-3-wipe.webp',
  },
  {
    title: 'Add tabs or glue',
    text: 'Put a sticky tab on your nail, or a thin, even layer of nail glue for longer wear.',
    image: '/illustrations/apply/step-4-tabs-or-glue.webp',
  },
  {
    title: 'Place at 45°',
    text: 'Place the press-on at the base of your nail at a 45° angle, then lower it flat towards the tip.',
    image: '/illustrations/apply/step-5-place.webp',
  },
  {
    title: 'Press and hold',
    text: 'Press down gently and hold for 30 seconds. Keep your hands dry for the first 2 hours.',
    image: '/illustrations/apply/step-6-press.webp',
  },
];

export const REMOVE_STEPS: GuideStep[] = [
  {
    title: 'Soak',
    text: 'Soak your nails in warm, soapy water with a little oil for 10 to 15 minutes.',
    image: '/illustrations/remove/step-1-soak.webp',
  },
  {
    title: 'Lift',
    text: 'Gently lift each press-on with the cuticle pusher. Do not force it: soak a little longer instead.',
    image: '/illustrations/remove/step-2-lift.webp',
  },
  {
    title: 'Wipe your nails',
    text: 'Wipe your own nails clean with an alcohol pad.',
    image: '/illustrations/remove/step-3-wipe.webp',
  },
  {
    title: 'File the back',
    text: 'Gently file the back of each press-on to take off the old tab or glue.',
    image: '/illustrations/remove/step-4-file.webp',
  },
  {
    title: 'Wipe the back',
    text: 'Wipe the back of each press-on with an alcohol pad and let it dry.',
    image: '/illustrations/remove/step-5-wipe-back.webp',
  },
  {
    title: 'Store',
    text: 'Put the press-ons back in their box, flat and dry, ready for the next time.',
    image: '/illustrations/remove/step-6-store.webp',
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
