/**
 * Demo orders for the admin (milestone i). Dates are days before "now", so the dashboard always
 * has recent activity. Numbers stop below VRH-2049, where orders placed in this browser start.
 */
import type { Order, PaymentMethod, ShippingMethod } from '@/lib/schemas';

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
      firstName: 'Priya',
      lastName: 'Nair',
      email: 'priya.nair@example.com',
      phone: '9847077889',
    },
    address: { street: '19 Marine Drive', city: 'Kochi', state: 'Kerala', pin: '682031' },
    items: [{ productSlug: 'velvet-oxblood', qty: 1 }],
    tracking: { courier: 'BlueDart', awb: '7702 1150 9921' },
  },
];
