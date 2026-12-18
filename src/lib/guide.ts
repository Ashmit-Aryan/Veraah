/** The 12-step apply and remove guide. Draft copy: confirm the timings before launch. */
import type { GuideStep } from '@/lib/sizing';

export const APPLY_STEPS: GuideStep[] = [
  {
    title: 'Buff',
    text: 'Gently buff the shine off each nail so the adhesive can hold.',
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
    text: 'Press a jelly tab onto the press-on, or brush on a thin, even layer of glue for longer wear.',
    image: '/illustrations/apply/step-04-tabs.svg',
  },
  {
    title: 'Press',
    text: 'Set the press-on at your cuticle at a slight angle, then lower it flat towards the tip.',
    image: '/illustrations/apply/step-05-press.svg',
  },
  {
    title: 'Hold',
    text: 'Press firmly for about 30 seconds. Keep nails dry for the first hour.',
    image: '/illustrations/apply/step-06-hold.svg',
  },
];

export const REMOVE_STEPS: GuideStep[] = [
  {
    title: 'Soak',
    text: 'Soak your fingertips in warm, soapy water for about 10 minutes.',
    image: '/illustrations/remove/step-01-soak.svg',
  },
  {
    title: 'Lift',
    text: 'Slide a cuticle stick under the side edge and lift gently. Never pull or pry.',
    image: '/illustrations/remove/step-02-lift.svg',
  },
  {
    title: 'Oil',
    text: 'Work a little cuticle oil under the edge to loosen the adhesive.',
    image: '/illustrations/remove/step-03-oil.svg',
  },
  {
    title: 'Wipe',
    text: 'Rub off any tab or glue left on your nails with an oil-soaked cotton pad.',
    image: '/illustrations/remove/step-04-wipe.svg',
  },
  {
    title: 'Clean',
    text: 'Wash each press-on with mild soap and take the old tab or glue off the back. Let it dry fully.',
    image: '/illustrations/remove/step-05-clean.svg',
  },
  {
    title: 'Store',
    text: 'Keep the set in its keepsake box, flat and dry, ready for the next time.',
    image: '/illustrations/remove/step-06-store.svg',
  },
];

/** The care cycle for one set, from wearing it to wearing it again. Draft copy, as above. */
export const CARE_STEPS: GuideStep[] = [
  {
    title: 'While you wear them',
    text: 'Wear gloves for long washing-up, keep your hands moisturised and give your cuticles a drop of oil each evening.',
    image: '/illustrations/care/daily.svg',
  },
  {
    title: 'After you take them off',
    text: 'Wash each nail gently with mild soap, peel the old tab or glue off the back, and let them dry fully.',
    image: '/illustrations/care/clean.svg',
  },
  {
    title: 'Between wears',
    text: 'Keep the set flat and dry in its keepsake box, in finger order, away from heat and direct sunlight.',
    image: '/illustrations/care/store.svg',
  },
  {
    title: 'Next time',
    text: 'Prep your nails as on day one and use fresh tabs or glue. Old adhesive never holds twice.',
    image: '/illustrations/care/reapply.svg',
  },
];
