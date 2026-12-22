/** All interface icons, drawn for this game on a 24 (small) or 48 (power-up) grid. Fill follows the text colour, .k follows the accent. */
import { svg } from './dom';

const S: Record<string, string> = {
  pause: '<path d="M6 4h4.5l-1.5 16H4.5zM14.5 4H19l-1.5 16H13z"/>',
  play: '<path d="M6 3l15 9L4 21z"/>',
  retry: '<path d="M12.5 4a8 8 0 1 0 7.6 10.4l-3-.9A4.9 4.9 0 1 1 12.5 7.1c1.2 0 2.3.4 3.2 1.1L13 11h8.4V2.6l-3.3 3.2A8 8 0 0 0 12.5 4z"/>',
  map: '<path d="M9 3L3 5.5V21l6-2.5 6 2.5 6-2.5V3l-6 2.5zm.8 2.7l4.4 1.8v10.8l-4.4-1.8z"/>',
  gear: '<path fill-rule="evenodd" d="M10 2h4l.6 2.8 1.9 1.1 2.7-.9 2 3.5-2.1 1.9v2.2l2.1 1.9-2 3.5-2.7-.9-1.9 1.1L14 22h-4l-.6-2.8-1.9-1.1-2.7.9-2-3.5 2.1-1.9v-2.2L2.8 8.5l2-3.5 2.7.9 1.9-1.1zm2 6.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"/>',
  car: '<path fill-rule="evenodd" d="M6.2 6.5h9.3l3.6 4.3 3.4 1.2.5 5h-2.3a2.9 2.9 0 0 1-5.7 0H9a2.9 2.9 0 0 1-5.7 0H1l.6-5.5zM7.6 8.2l-1.5 2.8h5V8.2zm5.2 0V11h3.7l-2.2-2.8z"/>',
  home: '<path d="M12 3L2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"/>',
  back: '<path d="M15.5 3L6 12l9.5 9 2.3-2.5L11 12l6.8-6.5z"/>',
  next: '<path d="M8.5 3L18 12l-9.5 9-2.3-2.5L13 12 6.2 5.5z"/>',
  lock: '<path fill-rule="evenodd" d="M7 10V7.5a5 5 0 0 1 10 0V10h2v11H5V10zm2.6 0h4.8V7.5a2.4 2.4 0 0 0-4.8 0zM11 14v4h2v-4z"/>',
  star: '<path d="M12 1.8l3 6.7 7.2.7-5.4 4.9 1.6 7.2L12 17.5l-6.4 3.8 1.6-7.2L1.8 9.2 9 8.5z"/>',
  scrap: '<path fill-rule="evenodd" d="M7 2.5h10L22.5 12 17 21.5H7L1.5 12zm5 5.2a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6z"/>',
  boost: '<path d="M4 20l8-7 8 7v-5.5l-8-7-8 7zM4 12l8-7 8 7V6.5L12-.5l-8 7z"/>',
  drift: '<path d="M3 21c0-8 3-13 9-15.5l-1-3.3L20 5l-5 7-.9-3.1C9.5 11 7.3 14.5 7.3 21zM10.5 21c.1-3 .9-5.2 2.5-7l2.9 1.3c-1.1 1.5-1.6 3.2-1.6 5.7z"/>',
  brake: '<path fill-rule="evenodd" d="M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM10.6 8v5.5h2.8V8zm0 6.7v2h2.8v-2zM4.4 4.2l1.5 1.9a8.6 8.6 0 0 0 0 11.8l-1.5 1.9a11 11 0 0 1 0-15.6zm15.2 0a11 11 0 0 1 0 15.6l-1.5-1.9a8.6 8.6 0 0 0 0-11.8z"/>',
  gas: '<path fill-rule="evenodd" d="M8.5 1.5h8.6L18.7 22.5H5.3zM10 5l-.3 2h6l-.2-2zm-.6 4.8l-.2 2h7l-.2-2zm-.5 4.8l-.2 2h7.8l-.2-2z"/>',
  left: '<path d="M16 3v18L4 12z"/>', right: '<path d="M8 3v18l12-9z"/>',
  up: '<path d="M3 16h18L12 4z"/>', down: '<path d="M3 8h18l-9 12z"/>',
  reset: '<path d="M4 13.5h16l1 5h-2.3a2.2 2.2 0 0 1-4.3 0H9.6a2.2 2.2 0 0 1-4.3 0H3zM12 1l5 5h-3.2v5h-3.6V6H7z"/>',
  bank: '<path d="M10.2 2h3.6v7H18l-6 6.5L6 9h4.2zM3 14h3.2v4.8h11.6V14H21v8H3z"/>',
  flag: '<path fill-rule="evenodd" d="M4 2h2.5v1H21l-2.5 5.5L21 14H6.5v8H4zm2.5 3v3.2h3.3V5zm6.6 0v3.2h3.4V5zM9.8 8.2v3.4h3.3V8.2z"/>',
  arena: '<path d="M12 1l2.6 6.2L21 4.5l-2.7 6.3L23.5 13l-5.8 2.2 1.6 6-5.5-3-1.9 5.3-2.6-5.3-5.8 2.4 2.2-5.5L.5 12.5l5.7-1.9L3.5 4.5l6.3 2.4z"/>',
  pileup: '<path fill-rule="evenodd" d="M2 23v-4.5l1.1-1 1.6-4.5h11.6l1.6 4.5 1.1 1V23h-3v-1.8H5V23zM6 14.5l-.9 2.7h10.8l-.9-2.7z"/><path fill-rule="evenodd" transform="rotate(24 15 7)" d="M8.5 11.5V7.7l1-.9L11 3h9.5l1.5 3.8 1 .9v3.8h-2.7V10h-9.1v1.5zM12 4.5l-.8 2.3h9.1l-.8-2.3z"/>',
  day: '<path d="M12 6.6a5.4 5.4 0 1 1 0 10.8 5.4 5.4 0 0 1 0-10.8zM10.8 1h2.4v3.8h-2.4zM10.8 19.2h2.4V23h-2.4zM1 10.8h3.8v2.4H1zM19.2 10.8H23v2.4h-3.8zM3.4 5l1.7-1.7 2.6 2.6L6 7.6zM16.3 18l1.7-1.7 2.6 2.7-1.7 1.7zM18 7.7l-1.7-1.7L19 3.3 20.7 5zM7.7 18L5 20.7 3.4 19 6 16.3z"/>',
  sunset: '<path d="M5.4 14a6.6 6.6 0 0 1 13.2 0zM10.8 2.5h2.4v3.6h-2.4zM2.6 7.2l1.7-1.7L7 8.1 5.3 9.8zM18.7 9.8L17 8.1l2.7-2.6 1.7 1.7zM1 15.8h22v2.4H1zM5 20h14v2.4H5z"/>',
  night: '<path d="M13.6 2.2A10 10 0 1 0 21.8 16 8.6 8.6 0 0 1 13.6 2.2zM18 3l.9 2.4 2.4.9-2.4.9L18 9.6l-.9-2.4-2.4-.9 2.4-.9z"/>',
  roam: '<path fill-rule="evenodd" d="M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21zm0 2.7a7.8 7.8 0 1 0 0 15.6 7.8 7.8 0 0 0 0-15.6zM16.6 7.4l-2.7 6.5-6.5 2.7 2.7-6.5z"/>',
  sound: '<path d="M3 8.5h4L13 3v18l-6-5.5H3zM15.5 7.5c3 2 3 7 0 9zM18 4.5c5 3.5 5 11.5 0 15l-1-1.7c3.6-2.8 3.6-8.8 0-11.6z"/>',
  eye: '<path fill-rule="evenodd" d="M12 5c5 0 8.7 3.5 10.5 7-1.8 3.5-5.5 7-10.5 7S3.3 15.5 1.5 12C3.3 8.5 7 5 12 5zm0 2.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zm0 2.4a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z"/>',
  hand: '<path d="M9 2.5c1.3 0 2.1 1 2.1 2.2v6l6.3 1.2c1.7.3 2.8 1.7 2.6 3.5L19.2 22H9.5l-5.3-6.7c-.7-1 .3-2.5 1.7-2.1l1.1.5v-9c0-1.2.8-2.2 2-2.2z"/>',
  wheel: '<path fill-rule="evenodd" d="M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21zm0 2.6a7.9 7.9 0 0 0-7.5 5.5L9 10.5h6l4.5-.9A7.9 7.9 0 0 0 12 4.1zM4.1 12.4a7.9 7.9 0 0 0 6.3 7.3L9.3 14zm15.8 0L14.7 14l-1.1 5.7a7.9 7.9 0 0 0 6.3-7.3z"/>',
  check: '<path d="M9.5 20.5L2 13l2.8-2.8 4.2 4.2L19.2 4 22 6.8z"/>',
  close: '<path d="M5.2 2.5L12 9.3l6.8-6.8 2.7 2.7L14.7 12l6.8 6.8-2.7 2.7L12 14.7l-6.8 6.8-2.7-2.7L9.3 12 2.5 5.2z"/>',
  burst: '<path d="M12 0l2.2 7.1L20 3l-2.8 6.6L24 12l-6.8 2.4L20 21l-5.8-4.1L12 24l-2.2-7.1L4 21l2.8-6.6L0 12l6.8-2.4L4 3l5.8 4.1z"/>',
  diamond: '<path d="M12 1l11 11-11 11L1 12z"/>',
  trophy: '<path d="M6 2h12v2h4c0 5-2 7.5-5.2 8A6 6 0 0 1 13.5 14.5V18H17v4H7v-4h3.5v-3.5A6 6 0 0 1 7.2 12C4 11.5 2 9 2 4h4zm0 4H4.3c.3 1.8 1 2.9 2 3.4zm12 0l-.3 3.4c1-.5 1.7-1.6 2-3.4z"/>',
  clock: '<path fill-rule="evenodd" d="M9.5.5h5v2.7a10 10 0 1 1-5 0zM12 5.5a7.3 7.3 0 1 0 0 14.6 7.3 7.3 0 0 0 0-14.6zM10.8 7.5h2.4v5l3 2-1.3 1.9-4.1-2.7z"/>',
  engine: '<path d="M8 4h8v2.5h-2.7V8H17l2 2.5h1V8h3v11h-3v-2.5h-1L17 19H8l-3-3H3.5v3H1V9h2.5v3H5V8h5.3V6.5H8z"/>',
  armour: '<path d="M12 1l9 3v8c0 5-3.5 8.5-9 11-5.5-2.5-9-6-9-11V4zm0 3.5L6 6.5V12c0 3 2 5.3 6 7.4z"/>',
  nitro: '<path d="M9 1h6v2.5h-1.6V5c2.2.6 3.6 2.2 3.6 4.5V21c0 1.2-.8 2-2 2H9c-1.2 0-2-.8-2-2V9.5C7 7.2 8.4 5.6 10.6 5V3.5H9zm3.6 8L9 15.5h2.5L11 20l4-6.5h-2.7z"/>',
  mph: '<path d="M12 4A10 10 0 0 0 3.3 19h3a7.5 7.5 0 1 1 11.4 0h3A10 10 0 0 0 12 4zm5 5l-6.5 5.5a2 2 0 1 0 2.7 2.7z"/>',
  horn: '<path d="M2 9h5L20 3v18L7 15H6l1.5 5.5H4.2L2.8 15H2zM21.5 8.5c2 1.500 2 5.500 0 7z"/>',
  trash: '<path d="M9 2h6l1 2h5v3H3V4h5zM5 8.5h14L18 22H6zm4 2.5l.5 8h1.8l-.3-8zm4 0l-.3 8h1.8l.5-8z"/>',
  tilt: '<path fill-rule="evenodd" d="M4.5 6.8l14-3.3 2.4 10.2-14 3.3zm2.8 2l1.3 5.6 9.5-2.2-1.3-5.6zM3 18.5l1.6 3 3.2-1.5-.4-1 3-.7c2.6-.4 5.3-.3 7.9.5l-.4 1.1 3.3 1.3 1.4-3.1-3.3-1.3-.4 1a18 18 0 0 0-11.8-.1l-.4-.9z"/>',
  helmet: '<path fill-rule="evenodd" d="M10 3.2h4V9h1.300V4.200A8.600 8.600 0 0 1 20.600 12v2.500H3.400V12A8.600 8.600 0 0 1 8.700 4.200V9H10zM1.500 16h21v3.200h-21z"/>',
  lights: '<path d="M2 5.500h7.500a6.500 6.500 0 0 1 0 13H2C3.500 14.500 3.500 9.500 2 5.500zM17 5l5-1.500.6 2.300-5 1.500zM17.500 10.800h5.500v2.400h-5.500zM17 19l.6-2.300 5 1.500L22 20.500z"/>',
  siren: '<path fill-rule="evenodd" d="M6 20v-7a6 6 0 0 1 12 0v7h2.500v2.500h-17V20zM10.800 0h2.400v4h-2.400zM2.600 4.300l1.700-1.700L7 5.400 5.300 7zM19.700 2.600l1.700 1.700L18.700 7 17 5.400zM9 13v4h2v-4a1.500 1.500 0 0 1 1.500-1.500v-2A3.500 3.500 0 0 0 9 13z"/>',
  crash: '<path fill-rule="evenodd" d="M12 1.500L23.500 22H.5zM10.700 8.500l.4 6.500h1.800l.4-6.500zm.2 8.200v2.400h2.200v-2.400z"/>',
  bus: '<path fill-rule="evenodd" d="M3 3h18l1.500 3v12h-2v2.500h-4V18h-9v2.500h-4V18h-2V6zm.8 4.500v5h16.400v-5zM4 14.500v1.800h3v-1.800zm13 0v1.800h3v-1.800z"/>',
  glassy: '<path fill-rule="evenodd" d="M2 2h20v20H2zm2.500 2.500v15h15v-15zM7 13l6-6h3.500L7 16.500zM12 17l5-5v3.500L15.500 17z"/>',
  hidden: '<path d="M12 2a6 6 0 0 1 6 6c0 3.5-3 4.3-4.3 6-.4.5-.4 1-.4 1.8h-3c0-3.9 4.5-4.7 4.5-7.7a2.8 2.8 0 0 0-5.6 0H6a6 6 0 0 1 6-6.1zM10.2 18h3.4v3.5h-3.4z"/>',
};

/** Power-ups: 48 grid, white shape with one accent part (.k). */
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
  generic: '<path d="M24 3l19 10.5v21L24 45 5 34.5v-21z"/><path class="k" d="M24 11l5 9 9 2-7 6 2 10-9-5-9 5 2-10-7-6 9-2z"/>',
};
/** Other spellings the power-up module may use. */
const ALIAS: Record<string, string> = { ballandpain: 'ballpain', ball: 'ballpain', wreckingball: 'ballpain', magnet: 'lovetrap', love: 'lovetrap', shockwave: 'slammer', slam: 'slammer', plow: 'snowplow', plough: 'snowplow', giant: 'bigdeal', big: 'bigdeal', potato: 'hotpotato', hot: 'hotpotato', moon: 'moonboots', bounce: 'pinball', tornado: 'spincycle', spin: 'spincycle', rush: 'rushhour', traffic: 'rushhour' };

export type IconName = keyof typeof S;
export function icon(name: string, cls = ''): SVGSVGElement {
  return svg(`<svg viewBox="0 0 24 24" fill="currentColor">${S[name] ?? S.diamond}</svg>`, 'ic ' + cls);
}
export function powerKey(id: string): string { const k = id.toLowerCase().replace(/[^a-z]/g, ''); return P[k] ? k : ALIAS[k] ?? 'generic'; }
export function powerIcon(id: string, cls = ''): SVGSVGElement {
  return svg(`<svg viewBox="0 0 48 48" fill="currentColor">${P[powerKey(id)]}</svg>`, 'pic ' + cls);
}
export const smallIcons = Object.keys(S), powerIcons = Object.keys(P);
