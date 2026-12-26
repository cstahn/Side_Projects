/**
 * How much memory this device may spend. A phone kills a page that takes too much and loads it again: a tester's iPhone did that to v0.3 at the first tap (docs/PHONE-v0.3.1.md). So everything big asks here before it is made.
 * phone = iPhones, iPads (also those that call themselves Macs) and Android. `?phone` and `?desk` behind the address force it, for tests.
 * light = 0 as usual; 1 after the page was killed once: smaller pictures, less sound; 2 after it was killed again: the smallest of everything. core/guard.ts sets it before the game is built, and nothing changes it afterwards.
 */
const Q = typeof location === 'undefined' ? '' : location.search, N = typeof navigator === 'undefined' ? null : navigator;
export const budget: { phone: boolean; light: 0 | 1 | 2 } = {
  phone: /[?&]phone\b/.test(Q) || (!/[?&]desk\b/.test(Q) && !!N && (/iPhone|iPad|iPod|Android|Mobile/i.test(N.userAgent) || ((N.maxTouchPoints ?? 0) > 2 && /Mac/.test(N.userAgent)))),
  light: 0,
};
