/** The bend sign that points left. Its mesh is the right-pointing one in a mirror (src/render/assets.ts makes it when the pack is read). */
import { PROP_LIGHTS, PROPS } from './propdefs';
PROPS.sign_arrow_l ??= { ...PROPS.sign_arrow, id: 'sign_arrow_l', type: 'sign_arrow_l', mesh: 'p_sign_arrow_l', pieces: [] };

/** What small things throw on the pavement at night. A machine, a bus stop or a telephone box is a coloured lamp that happens to sell something. */
const L = PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>, hue = (type: string, color: number, intensity: number, radius: number): void => { const l = L[type]?.[0]; if (l) L[type] = [{ ...l, color, intensity, radius }, ...L[type].slice(1)]; };
hue('vending_machine', 0x4fb4ff, 0.95, 7); hue('bus_shelter', 0x8fc4ff, 0.95, 9); hue('phonebox', 0x4fe0d0, 0.75, 6.5); hue('neon_sign_post', 0xff4a5c, 1.2, 12); hue('noodle_stall', 0xff7436, 0.85, 8.5); hue('fruit_stall', 0xffb04c, 0.7, 7.5);
hue('kiosk', 0xffa040, 0.8, 8.5); hue('gas_pump', 0x8fe0ff, 0.8, 8); hue('shop_window', 0xffb468, 0.75, 7.5); hue('floodlight', 0xd6e4ff, 1.6, 15);
