import { expect, test } from 'vitest';
import { buildMap } from '/home/user/Side_Projects/wreckline/src/world/world';
import { PROPS } from '/home/user/Side_Projects/wreckline/src/world/propdefs';
test('all props known', () => { const m = buildMap(), bad = new Set(m.b.props.map((p: any) => p.type).filter((t: string) => !PROPS[t])); expect([...bad]).toEqual([]); }, 60000);
