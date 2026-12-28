/**
 * NYDC 2.0 Social Media Content Calendar — Pure Data, Generator & RBAC Helpers
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */
export const DEF_DATES = {
  reveal: '2027-01-30',
  reg: '2027-03-01',
  venue: '2027-04-01',
  event: '2027-07-31'
};
export const KEY_DATE_LABELS = {
  reveal: 'Committees and competitions reveal',
  reg: 'Registrations open',
  venue: 'Venue reveal',
  event: 'Event day 1'
};
export const DEFAULT_TEAM_MEMBERS = [];
export const CONTENT_TYPES = ['Reel', 'Post', 'Story'];
export const STATUS_OPTIONS = ['Not completed', 'Completed', 'Delayed'];
export const ROLE_LABELS = {
  founder: 'Founder',
  sm_head: 'SM Dept. Head',
  admin: 'Admin',
  sm_member: 'Team Member'
};
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const FALLBACK_ADMIN_EMAIL = 'dhamindhankher2010@gmail.com';
const HOLIDAY_2026_RAW =
  '12-01 World AIDS Day|12-04 Indian Navy Day|12-10 Human Rights Day|12-22 National Mathematics Day|12-25 Christmas*|12-31 New Year’s Eve*';
const HOLIDAY_RAW =
  '01-01 New Year*|01-12 National Youth Day*|01-13 Lohri|01-15 Makar Sankranti / Pongal|01-24 Day of Education|01-26 Republic Day*|01-30 Martyrs’ Day|02-11 Basant Panchami|02-28 National Science Day|03-06 Maha Shivratri|03-08 Women’s Day*|03-10 Eid-ul-Fitr (tentative)*|03-22 Holika Dahan|03-23 Holi and Shaheed Diwas*|03-26 Good Friday|04-07 Ugadi / Gudi Padwa|04-14 Ambedkar Jayanti*|04-15 Ram Navami|04-19 Mahavir Jayanti|04-22 Earth Day|05-01 Labour Day|05-09 Mother’s Day|05-11 National Technology Day|05-17 Eid-ul-Zuha (tentative)*|05-20 Buddha Purnima|06-05 Environment Day|06-16 Muharram (tentative)|06-20 Father’s Day|06-21 Yoga Day|07-01 Doctors’ Day|07-15 World Youth Skills Day|07-18 Mandela Day|07-26 Kargil Vijay Diwas|08-01 Friendship Day';
export const HOLIDAYS = [
  ...HOLIDAY_2026_RAW.split('|').map((s) => ({
    d: '2026-' + s.slice(0, 5),
    n: s.slice(6).replace('*', ''),
    big: s.endsWith('*')
  })),
  ...HOLIDAY_RAW.split('|').map((s) => ({
    d: '2027-' + s.slice(0, 5),
    n: s.slice(6).replace('*', ''),
    big: s.endsWith('*')
  }))
