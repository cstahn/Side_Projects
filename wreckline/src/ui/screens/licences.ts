/** Who made the parts that are not ours, with the full licence texts, as those licences ask. Same facts as docs/CREDITS-v0.2.md. */
import three from '../../../node_modules/three/LICENSE?raw';
import rapier from '../../../node_modules/@dimforge/rapier3d-compat/LICENSE?raw';
import capacitor from '../../../node_modules/@capacitor/core/LICENSE?raw';
import archivo from '../../../node_modules/@fontsource-variable/archivo/LICENSE?raw';
import anton from '../../../node_modules/@fontsource/anton/LICENSE?raw';
import barlow from '../../../node_modules/@fontsource/barlow-condensed/LICENSE?raw';
import { btn, el } from '../dom';
import { icon } from '../icons';
import type { Shell } from './common';

const CC0 = `These pictures, skies and sounds were given to everybody by their makers (CC0 1.0, public domain). No credit is asked for. We say thank you anyway.

polyhaven.com
Rob Tuytel: Aerial Asphalt 01, Blue Metal Plate, Brown Planks 03, Cobblestone Floor 08, Dry Ground Rocks, Green Rough Planks, Metal Plate 02, Red Brick 03, Rocks Ground 01, Rusty Metal 02, Sandstone Blocks 04, Wood Planks Grey
Sergej Majboroda: Auto Service, Cinema Lobby, Combination Room, Comfy Café, Decor Shop, Entrance Hall, Machine Shop 01, Machine Shop 02, Marry Hall, Photo Studio 01, Unfinished Office Night, Yoga Room
Greg Zaal: Blinds, Cayley Interior, Hotel Room, Kiara Interior, Lythwood Lounge, Lythwood Room, Poly Haven Studio, Reading Room, Rogland Clear Night, Small Empty House, Umhlanga Sunrise, Wooden Lounge
Dimitrios Savva: Asphalt Pit Lane, Clean Asphalt, Dense Sand, White Stucco 02
Dimitrios Savva, Jarod Guest: Hospital Room 2, Industrial Workshop Foundry, Small Workshop, Workshop
Savva Zakharov: Newman Cafeteria, Newman Locker Room, Tool Cart, University Workshop
Charlotte Baglioni: Concrete Pavement, Leafy Grass, Withered Grass
Amal Kumar: Dry Riverbed Rock, Painted Plaster Wall, White Stucco
Greg Zaal (original), Jarod Guest (sky edits): Kloofendal 48d Partly Cloudy (Pure Sky), Kloppenheim 06 (Pure Sky), Rocky Ridge (Pure Sky)
Oliksiy Yakovlyev: Children's Hospital, Sculpture Exhibition
Dario Barresi, Charlotte Baglioni: Concrete Wall 008, Wooden Planks
MP: Covered Car, Old Tyre
Kuutti Siitonen: Hanging Industrial Lamp, Pot Enamel 01
Sergej Majboroda (original), Jarod Guest (sky edits): Overcast Soil (Pure Sky), Sunflowers (Pure Sky)
Dairon Sanchez: Bar Chair Round 01
Rico Cilliers: Brass Pot 01
Rahul Chaudhary: Cardboard Box 01
Joe Seabuhr: Cash Register 01
James Ray Cock, Jenelle van Heerden, Dario Barresi: Cliff Side
Dimitrios Savva, Rico Cilliers: Concrete Floor Worn 001
Jenelle van Heerden, Dimitrios Savva: Gravel Floor 02
Dario Barresi: Gravelly Sand
Ulan Cabanilla: Metal Stool 02
Yann Kervran, John Hutcheson: Metal Tool Chest
Mateusz Sadek: Metal Toolbox
Dario Barresi, Dimitrios Savva: Mud Cracked Dry 03
Jenelle van Heerden, Dario Barresi (Poly Haven): Namaqualand Boulder 03
Jenelle van Heerden (Poly Haven): Namaqualand Boulder 04
Greg Zaal, Jenelle van Heerden (Poly Haven): Namaqualand Boulder 06
PierreB3D: Plastic Crate 01
James Ray Cock: Potted Plant 04
Slinc: Propane Tank
Dario Barresi, Jenelle van Heerden: Relax Inn Seaview Suite
Dario Barresi, Rico Cilliers: Rock Face 03
Grzegorz Wronkowski: Story Studio 01
Oliver Harries: Wooden Bowl 01
Luca B: Worn Metal Rack

ambientcg.com
ambientCG (Lennart Demes): Bark004, Foliage001, GraffitiSet001, Grass004, LeafSet002, LeafSet004, LeafSet005, LeafSet010, LeafSet016, LeafSet017, LeafSet019, LeafSet022, LeafSet024

opengameart.org
rubberduck: 100 CC0 metal and wood SFX, 100 CC0 SFX, 100 CC0 SFX #2, 75 CC0 breaking / falling / hit sfx, 25 CC0 bang / firework SFX, 40 CC0 water / splash / slime SFX
bart: 68 Workshop Sounds, 33 metal clang sounds from cast iron pans
blacklodgegames: 27 Metal Audio Samples (SFX)
Till Behrend (submitted by TinyWorlds): Glass Break
Joth: Chunky Explosion
EZduzziteh: Explosions
Independent.nu (submitted by qubodup): 5 break, crunch impacts, 35 wooden cracks/hits/destructions
qubodup: Crash Collision
Spring Spring: Mechanical Explosion
Ylmir: Rain (loopable)
WuxiaScrub: Rain + Long Thunder

Everything else, from the cars to the wordmark, was made for this game.`;
const LIST: readonly (readonly [string, string, string])[] = [
  ['three.js', 'Draws the city. MIT licence.', three], ['Rapier', 'Physics by Dimforge. Apache License 2.0.', rapier], ['Capacitor', 'Puts the game on the phone. MIT licence.', capacitor],
  ['Archivo', 'All letters and numbers. SIL Open Font License 1.1.', archivo], ['Anton', 'The letters on some signs in the city. SIL Open Font License 1.1.', anton], ['Barlow Condensed', 'The letters in the port and at the beach. SIL Open Font License 1.1.', barlow], ['Inter', 'The letters on the cars. Copyright The Inter Project Authors (https://github.com/rsms/inter). SIL Open Font License 1.1.', archivo.slice(archivo.indexOf('This Font Software'))], ['Pictures and sounds', 'Free for everyone. CC0 1.0.', CC0],
];
/** One row each; a tap unfolds the full text. The text is only put on the page when it is asked for. */
export function licenceRows(sh: Shell): HTMLElement[] {
  return LIST.flatMap(([name, what, text]) => {
    const pre = el('div', 'lic off'), row = btn({ cls: 'row nav row-bt', act: () => { const open = pre.classList.toggle('off'); if (!pre.firstChild) pre.textContent = text.replace(/([^\n])\n(?=[^\n\s])/g, '$1 ').trim(); row.classList.toggle('open', !open); row.setAttribute('aria-expanded', String(!open)); sh.sound('tap'); } }, el('div', 'row-l', el('span', '', name), el('small', '', what)), icon('next'));
    return [row, pre];
  });
}
