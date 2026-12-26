import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

/** Everything inside #stage inherits its CSS variables. `--k` was one of them once, and the interface used the same name for a colour: orange dots went empty and a green number white. */
it('the names the stage gives its measures belong to nobody else', () => {
  const dir = new URL('../src/ui', import.meta.url).pathname, all = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : /\.(css|ts)$/.test(e.name) ? [path.join(d, e.name)] : [])), own = /--(it|ir|ib|il|mid|sl|sr|st|sb|zoom)\s*:|setProperty\('--(it|ir|ib|il|mid|sl|sr|st|sb|zoom)'/, off: string[] = [];
  for (const f of all(dir)) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (own.test(l) && !/^(#stage|:root)\b/.test(l) && !f.endsWith('stage.ts')) off.push(`${path.basename(f)}:${i + 1}`); }); expect(off).toEqual([]);
});
