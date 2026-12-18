/**
 * Demo orders for the admin (milestone i). Dates are days before "now", so the dashboard always
 * has recent activity. Numbers stop below VRH-2049, where orders placed in this browser start.
 */
import type { CustomOrderInput, Order, PaymentMethod, Review, ShippingMethod } from '@/lib/schemas';

export interface DemoOrderSeed {
  id: string;
  daysAgo: number;
  status: Order['status'];
  paymentMethod: PaymentMethod;
  paymentLabel: string;
  shippingMethod: ShippingMethod;
  customer: { firstName: string; lastName: string; email: string; phone: string };
  address: { street: string; city: string; state: string; pin: string };
  items: { productSlug: string; qty: number }[];
  tracking?: { courier: string; awb: string };
}

export const demoOrderSeeds: DemoOrderSeed[] = [
  {
    id: 'VRH-2047',
    daysAgo: 0,
    status: 'new',
    paymentMethod: 'upi',
    paymentLabel: 'UPI (GPay)',
    shippingMethod: 'standard',
    customer: {
      firstName: 'Rhea',
      lastName: 'Shah',
      email: 'rhea.shah@example.com',
      phone: '9820011223',
    },
    address: { street: '12 Lavelle Road', city: 'Bengaluru', state: 'Karnataka', pin: '560001' },
    items: [{ productSlug: 'swan-lake-pearl', qty: 1 }],
  },
  {
    id: 'VRH-2046',
    daysAgo: 2,
    status: 'packed',
    paymentMethod: 'cod',
    paymentLabel: 'Cash on delivery',
    shippingMethod: 'express',
    customer: {
      firstName: 'Tara',
      lastName: 'Kapoor',
      email: 'tara.kapoor@example.com',
      phone: '9811122334',
    },
    address: { street: '4 Prithviraj Road', city: 'New Delhi', state: 'Delhi', pin: '110011' },
    items: [
      { productSlug: 'velvet-oxblood', qty: 1 },
      { productSlug: 'sizing-kit', qty: 1 },
    ],
  },
  {
    id: 'VRH-2045',
    daysAgo: 4,
    status: 'shipped',
    paymentMethod: 'upi',
    paymentLabel: 'UPI (PhonePe)',
    shippingMethod: 'standard',
    customer: {
      firstName: 'Kavya',
      lastName: 'Iyer',
      email: 'kavya.iyer@example.com',
      phone: '9840033445',
    },
    address: { street: '22 Boat Club Road', city: 'Chennai', state: 'Tamil Nadu', pin: '600028' },
    items: [
      { productSlug: 'rose-wax-french', qty: 1 },
      { productSlug: 'adhesive-tabs-24', qty: 2 },
    ],
    tracking: { courier: 'Delhivery', awb: '1490 2245 7781' },
  },
  {
    id: 'VRH-2044',
    daysAgo: 6,
    status: 'shipped',
    paymentMethod: 'card',
    paymentLabel: 'Card ending 4242',
    shippingMethod: 'express',
    customer: {
      firstName: 'Ananya',
      lastName: 'Mehta',
      email: 'ananya.mehta@example.com',
      phone: '9876543210',
    },
    address: {
      street: '14B Pali Hill Residences',
      city: 'Mumbai',
      state: 'Maharashtra',
      pin: '400050',
    },
    items: [{ productSlug: 'atelier-keepsake', qty: 1 }],
    tracking: { courier: 'BlueDart', awb: '7702 1189 3304' },
  },
  {
    id: 'VRH-2043',
    daysAgo: 12,
    status: 'cancelled',
    paymentMethod: 'cod',
    paymentLabel: 'Cash on delivery',
    shippingMethod: 'standard',
    customer: {
      firstName: 'Ishita',
      lastName: 'Roy',
      email: 'ishita.roy@example.com',
      phone: '9830044556',
    },
    address: { street: '8 Ballygunge Place', city: 'Kolkata', state: 'West Bengal', pin: '700019' },
    items: [{ productSlug: 'lavender-mist', qty: 1 }],
  },
  {
    id: 'VRH-2042',
    daysAgo: 17,
    status: 'refunded',
    paymentMethod: 'upi',
    paymentLabel: 'UPI (Paytm)',
    shippingMethod: 'standard',
    customer: {
      firstName: 'Sana',
      lastName: 'Khan',
      email: 'sana.khan@example.com',
      phone: '9839055667',
    },
    address: { street: '31 Hazratganj', city: 'Lucknow', state: 'Uttar Pradesh', pin: '226001' },
    items: [{ productSlug: 'champagne-silk', qty: 1 }],
  },
  {
    id: 'VRH-2041',
    daysAgo: 21,
    status: 'delivered',
    paymentMethod: 'card',
    paymentLabel: 'Card ending 1881',
    shippingMethod: 'standard',
    customer: {
      firstName: 'Meera',
      lastName: 'Patel',
      email: 'meera.patel@example.com',
      phone: '9825066778',
    },
    address: { street: '5 CG Road', city: 'Ahmedabad', state: 'Gujarat', pin: '380009' },
    items: [
      { productSlug: 'swan-lake-pearl', qty: 2 },
      { productSlug: 'brush-on-glue', qty: 1 },
    ],
    tracking: { courier: 'Delhivery', awb: '1490 2210 0456' },
  },
  {
    id: 'VRH-2040',
    daysAgo: 26,
    status: 'delivered',
    paymentMethod: 'upi',
    paymentLabel: 'UPI (GPay)',
    shippingMethod: 'standard',
    customer: {
      firstName: 'Rhea',
      lastName: 'Shah',
      email: 'rhea.shah@example.com', // a repeat customer (also VRH-2047)
      phone: '9820011223',
    },
    address: { street: '12 Lavelle Road', city: 'Bengaluru', state: 'Karnataka', pin: '560001' },
    items: [{ productSlug: 'velvet-oxblood', qty: 1 }],
    tracking: { courier: 'BlueDart', awb: '7702 1150 9921' },
  },
];

/** Demo custom order requests. The shop's form stores nothing, so the admin shows these. */
export interface DemoCustomRequest extends Omit<CustomOrderInput, 'eventDate'> {
  id: string;
  daysAgo: number;
  eventInDays?: number;
}

export const demoCustomRequests: DemoCustomRequest[] = [
  {
    id: 'CUS-8K2PQ',
    daysAgo: 1,
    eventInDays: 40,
    name: 'Nisha Verma',
    email: 'nisha.verma@example.com',
    whatsapp: '9811234567',
    budget: '₹3,500+ (Bridal)',
    measurements: 'Thumb 16, index 12, middle 13, ring 12, little 9 (mm), both hands the same',
    designNotes:
      'Bridal set in deep red and gold to match my lehenga, with a small hand-painted paisley on the ring fingers. Almond, medium.',
  },
  {
    id: 'CUS-3TZ7M',
    daysAgo: 3,
    name: 'Aisha Qureshi',
    email: 'aisha.q@example.com',
    budget: '₹2,500–₹3,500',
    measurements: 'I usually wear size S in your sets',
    designNotes: 'Soft pearl chrome with a thin champagne line at the tip, short squoval for work.',
  },
  {
    id: 'CUS-9WD4L',
    daysAgo: 8,
    eventInDays: 12,
    name: 'Divya Menon',
    email: 'divya.menon@example.com',
    whatsapp: '9847012345',
    budget: '₹1,800–₹2,500',
    measurements: 'Size M, but my thumbs are wider: about 17 mm',
    designNotes:
      "Lavender milky base with tiny white florals on two nails for my sister's sangeet.",
  },
];

/** Reviews waiting for moderation (preview content, never shown in the shop). */
export const demoPendingReviews: Review[] = [
  {
    id: 'rev-pending-kiara',
    productSlug: 'champagne-silk',
    author: 'Kiara D.',
    city: 'Pune',
    rating: 4,
    title: 'Lovely shine',
    body: 'The finish is beautiful. Two nails popped off on day four, so I used the glue instead of the tabs.',
    shape: 'coffin',
    length: 'medium',
    sizeSet: 'S',
    verified: true,
    status: 'pending',
    demo: true,
    createdAt: '2026-12-16',
  },
  {
    id: 'rev-pending-zoya',
    productSlug: 'velvet-oxblood',
    author: 'Zoya R.',
    city: 'Hyderabad',
    rating: 2,
    body: 'Colour is gorgeous but the size M was too wide for me. Wish I had ordered the sizing kit first.',
    verified: false,
    status: 'pending',
    demo: true,
    createdAt: '2026-12-17',
  },
];
