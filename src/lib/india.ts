/**
 * A typed, pasted or filled in mobile number as 10 national digits. "+91", "91" and "0" in front are
 * dropped, not cut into a wrong number. It also runs after each key, where the "+" is long gone: 91 is
 * only the country code once there are more than ten digits.
 */
export const toNationalMobile = (value: string): string =>
  value
    .replace(/\D/g, '')
    .replace(/^0+/, '')
    .replace(/^91(?=[6-9]\d{8})/, '')
    .slice(0, 10);

/** States and union territories for the checkout address form. */
export const INDIAN_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;
