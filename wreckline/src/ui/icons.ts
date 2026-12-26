/**
 * All interface icons, drawn for this game on a 24 (small) or 48 (power-up) grid.
 * The small ones are lines of one weight with round ends; `F` marks the few solid parts. Line and fill follow the text colour. In the power-ups .k follows the accent.
 */
import { svg } from './dom';

/** A solid part inside a line icon. */ const F = 'fill="currentColor" stroke="none"', SOLID = 'fill="currentColor"';
const S: Record<string, string> = {
  pause: `<rect ${F} x="6" y="4.500" width="4" height="15" rx="1.200"/><rect ${F} x="14" y="4.500" width="4" height="15" rx="1.200"/>`,
  play: `<path ${SOLID} d="M8 5.500l10 6.500-10 6.500z"/>`,
  retry: '<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400"/><path d="M19.800 3.200v4h-4"/>',
  map: '<path d="M9 4.500L3.500 7v12.500L9 17l6 2.500 5.500-2.500V4.500L15 7zM9 4.500V17M15 7v12.500"/>',
  gear: '<path d="M4 7h9M17.500 7H20M4 17h2.500M11 17h9"/><circle cx="15.200" cy="7" r="2.300"/><circle cx="8.800" cy="17" r="2.300"/>',
  car: '<path d="M3 16.500v-3.200c0-.9.500-1.500 1.300-1.700l2-.6 2.300-3.600c.4-.6 1-.9 1.700-.9h4.200c.6 0 1.200.300 1.600.7l3 3.300 1.300.4c.8.300 1.300 1 1.300 1.800v3.800h-1.900M9.300 16.500h5.400M3 16.500h1"/><circle cx="6.700" cy="16.800" r="2"/><circle cx="17.300" cy="16.800" r="2"/>',
  home: '<path d="M4 11l8-6.500 8 6.500M6 9.500V19.500h12V9.500"/>',
  back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>',
  next: '<path d="M9.500 5.500L16 12l-6.500 6.500"/>',
  lock: '<rect x="5.500" y="10.500" width="13" height="9.500" rx="2"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>',
  star: `<path ${SOLID} stroke-width="1.200" d="M12 3.200l2.700 5.500 6.100.9-4.400 4.300 1 6L12 17.100l-5.400 2.800 1-6L3.200 9.600l6.100-.9z"/>`,
  scrap: '<path d="M7.600 4.200h8.800l4.400 7.800-4.400 7.800H7.600L3.200 12z"/><circle cx="12" cy="12" r="3.200"/>',
  boost: '<path d="M5.500 12.500L12 6l6.500 6.500M5.500 18.500L12 12l6.500 6.500"/>',
  drift: '<path d="M5 20c0-7.500 3.200-12 11-12.500M12.500 3.800l4 3.700-4 3.700M11.500 20c.1-3.400 1.500-5.600 4.500-6.600"/>',
  brake: '<circle cx="12" cy="12" r="5.200"/><path d="M12 9.500v3M12 14.600v.1M5.600 5.200a9.300 9.300 0 0 0 0 13.600M18.400 5.200a9.300 9.300 0 0 1 0 13.600"/>',
  gas: '<path d="M9 3.500h6.300c.6 0 1 .4 1.100 1l1.500 14.800c.1.700-.4 1.200-1.100 1.200H7.200c-.7 0-1.200-.5-1.100-1.200L7.900 4.500c.1-.6.5-1 1.100-1zM10 8.200h4.500M9.600 12h5.300M9.200 15.800h6.100"/>',
  flame: '<path d="M12.500 3c.6 3.600 5.700 5.700 5.700 11a6.200 6.200 0 0 1-12.400 0c0-2.600 1.400-4.200 2.600-5.700.3 1.500.9 2.300 1.900 2.900C10 8 10.700 5 12.500 3z"/>',
  rocket: '<path d="M9 15L6.200 12.200C8.500 7 12.500 3.800 19.800 4.200c.4 7.300-2.800 11.300-8 13.600L9 15zM6.700 11.700l-3.200.6 2.400-3.600 3-.6M12.300 17.300l-.6 3.200 3.600-2.400.6-3M6.500 17.500l-2.300 2.300"/><circle cx="14.600" cy="9.400" r="1.500"/>',
  ball: `<circle cx="12" cy="12" r="8.700"/><circle ${F} cx="9.600" cy="8" r="1.150"/><circle ${F} cx="13.600" cy="7.400" r="1.150"/><circle ${F} cx="12.900" cy="11.600" r="1.350"/>`,
  left: '<path d="M14.500 5L8 12l6.500 7"/>', right: '<path d="M9.500 5L16 12l-6.500 7"/>',
  up: '<path d="M5.500 15L12 8.500l6.500 6.500"/>', down: '<path d="M5.500 9l6.500 6.500L18.500 9"/>',
  reset: '<path d="M4 19.500v-2.300c0-.8.500-1.400 1.200-1.600l13.600 0c.7.200 1.200.8 1.200 1.600v2.300M7 15.600l1.300-2.900h7.400l1.300 2.900M12 9.500V3M9 5.800L12 3l3 2.800"/>',
  bank: '<path d="M12 3.500V14M7.800 10l4.200 4.200 4.200-4.200M4.500 15.500v4h15v-4"/>',
  flag: `<path d="M5.500 21V3.500M5.500 4.500h14v9.500h-14"/><path ${F} d="M5.500 4.500h4.700v4.700H5.500zM14.800 4.500h4.700v4.700h-4.700zM10.200 9.200h4.600V14h-4.600z"/>`,
  arena: '<ellipse cx="12" cy="8.500" rx="8.700" ry="4"/><path d="M3.300 8.500v6.500c0 2.200 3.900 4 8.700 4s8.700-1.800 8.700-4V8.500M8.300 12.200v6M15.700 12.200v6"/>',
  pileup: '<path d="M3 20.500v-2.700l1.800-3.800h8.400l1.800 3.800v2.700zM9.500 10.800l1-3.900 7.700-3.200 2.800 2.600 1 2.500-3.200 6.300-2.400-.9"/>',
  day: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.800M12 19.200V21M3 12h1.800M19.200 12H21M5.600 5.600l1.300 1.300M17.100 17.100l1.300 1.300M18.400 5.600l-1.300 1.300M6.900 17.100l-1.300 1.300"/>',
  sunset: '<path d="M7.500 15a4.500 4.500 0 0 1 9 0M2.500 15h19M6.500 19h11M12 5v2.500M4.800 8.300l1.700 1.500M19.200 8.300l-1.700 1.500"/>',
  night: '<path d="M19.500 14.600A8 8 0 0 1 9.400 4.500a8 8 0 1 0 10.100 10.100z"/>',
  rain: '<path d="M7.500 14a4 4 0 0 1-.2-8 5 5 0 0 1 9.500 1.200 3.500 3.500 0 0 1 .2 6.800zM8.500 17l-1 3M12.500 17l-1 3M16.500 17l-1 3"/>', fog: '<path d="M5 8h11M8 12h12M4 16h10M17 16h3"/>',
  roam: '<circle cx="12" cy="12" r="8.700"/><path d="M15.800 8.200l-2.300 5.300-5.300 2.300 2.300-5.300z"/>',
  sound: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4.300 4.300 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>',
  eye: '<path d="M2.800 12S6 5.800 12 5.800 21.200 12 21.200 12 18 18.200 12 18.200 2.800 12 2.800 12z"/><circle cx="12" cy="12" r="2.700"/>',
  hand: '<path d="M9 13V5.500a1.600 1.600 0 0 1 3.200 0v5l4.700.9c1.300.3 2 1.300 1.900 2.600l-.7 6.500H10.500l-5-5.700c-.9-1.200.500-2.700 1.800-1.900z"/>',
  wheel: '<circle cx="12" cy="12" r="8.700"/><circle cx="12" cy="12" r="2.200"/><path d="M9.800 11.500l-6-1.300M14.200 11.500l6-1.300M12 14.200v6.400"/>',
  check: '<path d="M4.500 12.500l5 5 10-11"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  burst: '<path d="M12 2.800l1.800 5.400 4.700-3.200-2 5.300 5.300 1.700-5.300 1.700 2 5.300-4.700-3.200L12 21.200l-1.800-5.400L5.500 19l2-5.300L2.200 12l5.300-1.700-2-5.300 4.700 3.200z"/>',
  diamond: `<path ${SOLID} d="M12 4l8 8-8 8-8-8z"/>`,
  trophy: `<path ${SOLID} stroke-width="1" d="M7.500 3.500h9v5.700a4.500 4.500 0 0 1-9 0zM11 13.500h2V18h3v2.500H8V18h3z"/><path d="M7.500 5.200H4.300c0 3 1.200 4.800 3.700 5.200M16.500 5.200h3.200c0 3-1.200 4.800-3.700 5.200"/>`,
  clock: '<circle cx="12" cy="13" r="7.700"/><path d="M12 8.800V13l2.900 1.900M9.500 2.500h5"/>',
  engine: '<path d="M8 7.500h6.500l2.500 3h2V9h2.500v8H19v-1.500h-1.500l-1.800 2.500H8.500L6 15.500V10zM8.500 4.500h5M11 4.500v3M3 10v5.500"/>',
  armour: '<path d="M12 3l7.500 2.500v6c0 4.500-3 7.500-7.500 9.500-4.500-2-7.500-5-7.500-9.500v-6z"/>',
  nitro: '<path d="M8.500 10c0-1.900 1.300-3 3.500-3s3.500 1.100 3.500 3v9c0 .9-.6 1.500-1.500 1.500h-4c-.9 0-1.500-.6-1.500-1.500zM12 7V4.500M9.500 3.500h5M8.500 13h7M8.500 16.500h7"/>',
  mph: '<path d="M5 18.500a9 9 0 1 1 14 0M12 13.500l4-4.500"/><circle cx="12" cy="13.500" r="1.300"/>',
  horn: '<path d="M3 10h4l10-5v14L7 14H3zM7 14l1 5.500M20 9.500a4 4 0 0 1 0 5"/>',
  trash: '<path d="M4.500 6.500h15M9 6.500V4h6v2.500M6.500 6.500l.8 13.500h9.400l.8-13.500M10.200 10.500v5.500M13.800 10.500v5.500"/>',
  flip: '<rect x="8.200" y="6.200" width="7.600" height="11.600" rx="1.600"/><path d="M3.500 11.500A8.700 8.700 0 0 1 11 3.300M11 3.300L8.700 1.700M11 3.300L9.300 5.600M20.500 12.500A8.700 8.700 0 0 1 13 20.700M13 20.700l2.300 1.600M13 20.700l1.700-2.300"/>',
  tilt: '<path d="M4.800 9.200l12.500-3.300c.8-.2 1.500.2 1.700 1l1.400 5.300c.2.800-.2 1.500-1 1.700L6.900 17.200c-.8.200-1.500-.2-1.700-1L3.800 10.900c-.2-.8.2-1.500 1-1.700zM8 20.800c2.600-.6 5.300-.6 8 0"/>',
  helmet: '<path d="M4 15.500V13a8 8 0 0 1 16 0v2.500M2.500 18.500h19M9.800 5.500V11M14.200 5.500V11"/>',
  lights: '<path d="M3.500 6.500H9a5.500 5.500 0 0 1 0 11H3.500c1.200-3.300 1.200-7.700 0-11zM17.500 7l3.500-1M18 12h3.500M17.500 17l3.500 1"/>',
  siren: '<path d="M7 19v-6a5 5 0 0 1 10 0v6M4.500 19.500h15M12 2.800v2M4.300 6l1.500 1.400M19.700 6l-1.500 1.400"/>',
  crash: '<path d="M12 4l9 15.500H3zM12 10v4.500M12 17v.1"/>',
  bus: '<path d="M5.500 4h13l1.500 3v11H4V7zM4 12.500h16M6.500 18v2.500M17.500 18v2.500M7.500 15.300h1M15.500 15.300h1"/>',
  glassy: '<rect x="4" y="4" width="16" height="16" rx="1.500"/><path d="M8 12.500L12.500 8M11.500 16l4.500-4.500"/>',
  hidden: '<path d="M8.300 9a3.700 3.700 0 1 1 5.500 3.300c-1.200.7-1.800 1.300-1.800 2.700M12 18.700v.1"/>',
};

/** Power-ups and weapons: 48 grid, white shape with one accent part (.k). */
const P: Record<string, string> = {
  slammer: '<path class="k" d="M2 38h9l2 4H1zM37 38h9l1 4H35zM6 29l7 4-1 3-9-4zM42 29l-7 4 1 3 9-4z"/><path d="M17 4h14v11h6L24 31 11 15h6zM13 34h22l3 8H10z"/>',
  lovetrap: '<path fill-rule="evenodd" d="M6 6h11v18a7 7 0 0 0 14 0V6h11v18a18 18 0 0 1-36 0z"/><path class="k" d="M6 6h11v7H6zM31 6h11v7H31zM24 22c-5-4-6-6-6-8.2C18 10 22.5 9.5 24 13c1.5-3.5 6-3 6 .8 0 2.2-1 4.2-6 8.2z"/>',
  snowplow: '<path fill-rule="evenodd" d="M9 22l3.5-2L17 8h14l4.5 12 3.5 2v4H9zM19.5 11.5l-2.6 7.5h14.2l-2.6-7.5z"/><path class="k" d="M2 27h10L8.5 43H5zM16 27h7l-3 16h-7.5zM27 27h7l1.5 16H28zM38 27h8l-3 16h-3.5z"/><path d="M12 27h4l-3.5 16h-4zM23 27h4l1 16h-8zM34 27h4l1.5 16h-4z"/>',
  bigdeal: '<path d="M9 27l5-10h20l5 10 4 3v11h-6v3h-7v-3H18v3h-7v-3H5V30zm7-6l-2.5 6h21L32 21z" fill-rule="evenodd"/><path class="k" d="M24 2l8 8h-5v4h-6v-4h-5zM3 4h9L9 7l4 4-2 2-4-4-3 3zM45 4h-9l3 3-4 4 2 2 4-4 3 3z"/><path class="k" d="M10 31h7v4h-7zM31 31h7v4h-7z"/>',
  ballpain: '<circle cx="31" cy="31" r="14"/><path class="k" d="M3 3l6-1 3 5-2 4-5-1zM10 10l5-1 3 4-2 5-5-1zM17 16l4-1 3 3-3 5-4-2z"/><path d="M24 27a8 8 0 0 1 8-7l-.5 3a5 5 0 0 0-4.5 5z" fill="#0a0a1c"/>',
  hotpotato: '<path d="M6 19h36v25H6zm15 0v10l3-2 3 2V19z" fill-rule="evenodd"/><path d="M4 13h40v5H4z"/><path class="k" d="M27 12c0-4 3-3 3-6-0-2-1-3-2-4 5 0 8 3 7 6 3-1 3-3 3-4 4 4 2 8-1 8z"/><path class="k" d="M10 34h9v5h-9z"/>',
  moonboots: '<path d="M29 4a19 19 0 1 0 15 27A17 17 0 0 1 29 4z"/><path class="k" d="M35 6l5 6h-3v7h-4v-7h-3zM44 15l3 4h-2v5h-3v-5h-2z"/>',
  pinball: '<path class="k" d="M24 1l4 8 8-4-1 9 9 1-6 6 7 6-9 2 2 9-8-3-4 8-4-8-8 4 1-9-9-1 6-6-7-6 9-2-2-9 8 3z"/><circle cx="24" cy="23" r="10"/><path d="M18 21a7 7 0 0 1 7-5v2.5a4 4 0 0 0-4 3z" fill="#0a0a1c"/>',
  spincycle: '<path d="M4 4h38l3 5H7zM9 12h31l-3 5H12zM14 20h22l-4 5H17zM19 28h14l-5 5h-7zM23 36h7l-6 9z"/><path class="k" d="M41 14l5 3-7 4zM8 21l-5 3 8 3zM37 30l5 2-7 3z"/>',
  rushhour: '<path  fill-rule="evenodd" transform="translate(11.5 12) scale(1.05)" d="M-10 9V1l2-1.5L-5 -8H5L8 -.5 10 1v8H6V6H-6v3zM-3.6 -5.5L-5.6 0H5.6L3.6 -5.5z"/><path  fill-rule="evenodd" transform="translate(36.5 12) scale(1.05)" d="M-10 9V1l2-1.5L-5 -8H5L8 -.5 10 1v8H6V6H-6v3zM-3.6 -5.5L-5.6 0H5.6L3.6 -5.5z"/><path class="k" fill-rule="evenodd" transform="translate(24 33) scale(1.5)" d="M-10 9V1l2-1.5L-5 -8H5L8 -.5 10 1v8H6V6H-6v3zM-3.6 -5.5L-5.6 0H5.6L3.6 -5.5z"/><path d="M8 25l5 6 1-8zM40 25l-5 6-1-8z"/>',
  rocket: '<path class="k" d="M39.2 5.4L38.0 20.1L25.0 9.2z"/><path d="M25.6 12.3L34.8 20.0L23.9 33.0L14.7 25.3zM17.0 29.9L19.0 31.6L8.7 43.8L6.7 42.1z"/><path class="k" d="M22.4 16.1L34.2 20.8L30.3 25.4L18.5 20.7z"/><path class="k" d="M9.5 29.3L13.2 31.8L15.2 31.1L14.0 29.3zM8.7 30.0L8.4 34.5L10.1 35.8L10.9 33.9zM7.8 29.7L3.7 31.7L3.4 33.8L5.5 33.6zM7.5 28.7L3.8 26.2L1.8 26.9L3.0 28.7zM8.3 28.0L8.6 23.5L6.9 22.2L6.1 24.1zM9.2 28.3L13.3 26.3L13.6 24.2L11.5 24.4zM24.0 42.1L27.1 43.5L28.5 42.5L27.3 41.3zM23.4 42.9L23.7 46.3L25.3 47.0L25.7 45.4zM22.4 42.8L19.6 44.8L19.8 46.5L21.4 46.1zM22.0 41.9L18.9 40.5L17.5 41.5L18.7 42.7zM22.6 41.1L22.3 37.7L20.7 37.0L20.3 38.6zM23.6 41.2L26.4 39.2L26.2 37.5L24.6 37.9z"/>',
  ball: '<path d="M37 3c2.900 0 4.600 2.200 4.600 5 0 3.200-1.700 5-1.700 7.600 0 4.200 4.600 7.400 4.600 15.400 0 5.600-1.500 9.800-2.800 13H32.300c-1.300-3.200-2.800-7.400-2.800-13 0-8 4.600-11.200 4.600-15.400 0-2.600-1.700-4.400-1.700-7.600 0-2.800 1.700-5 4.600-5z"/><path class="k" d="M33.900 13.600h6.200l-.2 3.400h-5.800z"/><circle cx="18" cy="30" r="16.400" fill="#0a0a1c"/><circle class="k" cx="18" cy="30" r="14.800"/><circle cx="14.500" cy="22.500" r="2.500" fill="#0a0a1c"/><circle cx="21.500" cy="21.500" r="2.500" fill="#0a0a1c"/><circle cx="20" cy="29" r="2.900" fill="#0a0a1c"/>',
  finale: '<path class="k" d="M28.8 18.5L36.0 23.1L39.7 22.1L37.3 19.1zM26.9 21.0L30.1 29.0L33.7 30.3L33.5 26.5zM24.0 22.0L21.9 30.3L24.0 33.5L26.1 30.3zM21.1 21.0L14.5 26.5L14.3 30.4L17.9 29.0zM19.2 18.5L10.7 19.1L8.3 22.1L12.0 23.1zM19.2 15.5L12.0 10.9L8.3 11.9L10.7 14.9zM21.1 13.0L17.9 5.0L14.3 3.7L14.5 7.5zM24.0 12.0L26.1 3.7L24.0 0.5L21.9 3.7zM26.9 13.0L33.5 7.5L33.7 3.6L30.1 5.0zM28.8 15.5L37.3 14.9L39.7 11.9L36.0 10.9z"/><circle cx="24" cy="17" r="3.4"/><path d="M9.0 8.2L12.6 10.2L14.4 9.3L13.1 7.8zM8.3 8.9L8.4 13.1L10.1 14.2L10.7 12.3zM7.3 8.7L3.8 10.9L3.7 12.9L5.6 12.5zM7.0 7.8L3.4 5.8L1.6 6.7L2.9 8.2zM7.7 7.1L7.6 2.9L5.9 1.8L5.3 3.7zM8.7 7.3L12.2 5.1L12.3 3.1L10.4 3.5zM42.0 9.0L45.6 10.1L47.0 9.0L45.6 7.9zM41.5 9.9L42.3 13.5L44.0 14.2L44.3 12.4zM40.5 9.9L37.7 12.4L38.0 14.2L39.7 13.5zM40.0 9.0L36.4 7.9L35.0 9.0L36.4 10.1zM40.5 8.1L39.7 4.5L38.0 3.8L37.7 5.6zM41.5 8.1L44.3 5.6L44.0 3.8L42.3 4.5z"/><path fill-rule="evenodd" d="M4 40a20 6 0 1 0 40 0a20 6 0 1 0-40 0zM9.500 40a14.500 3.200 0 1 1 29 0a14.500 3.200 0 1 1-29 0z"/>',
  generic: '<path d="M24 3l19 10.5v21L24 45 5 34.5v-21z"/><path class="k" d="M24 11l5 9 9 2-7 6 2 10-9-5-9 5 2-10-7-6 9-2z"/>',
};
/** Other spellings the power-up module may use. */
const ALIAS: Record<string, string> = { ballandpain: 'ballpain', wreckingball: 'ballpain', magnet: 'lovetrap', love: 'lovetrap', shockwave: 'slammer', slam: 'slammer', plow: 'snowplow', plough: 'snowplow', giant: 'bigdeal', big: 'bigdeal', potato: 'hotpotato', hot: 'hotpotato', moon: 'moonboots', bounce: 'pinball', tornado: 'spincycle', spin: 'spincycle', rush: 'rushhour', traffic: 'rushhour' };

export type IconName = keyof typeof S;
export function icon(name: string, cls = ''): SVGSVGElement {
  return svg(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${S[name] ?? S.diamond}</svg>`, 'ic ' + cls);
}
export function powerKey(id: string): string { const k = id.toLowerCase().replace(/[^a-z]/g, ''); return P[k] ? k : ALIAS[k] ?? 'generic'; }
export function powerIcon(id: string, cls = ''): SVGSVGElement {
  return svg(`<svg viewBox="0 0 48 48" fill="currentColor">${P[powerKey(id)]}</svg>`, 'pic ' + cls);
}
export const smallIcons = Object.keys(S), powerIcons = Object.keys(P);
