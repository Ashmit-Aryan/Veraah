/** Home "Worn & loved" quotes (Stitch home export). */
export interface Testimonial {
  quote: string;
  name: string;
  city: string;
  rating: number;
}

export const testimonials: Testimonial[] = [
  {
    quote:
      'Everyone thought I spent three hours at a salon. Put them on in ten minutes before dinner and reused them twice.',
    name: 'Ananya M.',
    city: 'Mumbai',
    rating: 5,
  },
  {
    quote:
      'The Swan Lake Pearl set looks so natural at the cuticle. Zero lifting for a full week of travel.',
    name: 'Rhea S.',
    city: 'Bengaluru',
    rating: 5,
  },
  {
    quote:
      'Unboxing felt like receiving a handwritten letter. The wax seal and keepsake case are gorgeous.',
    name: 'Tara K.',
    city: 'New Delhi',
    rating: 5,
  },
];
