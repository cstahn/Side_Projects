import type { EventMap } from './types';
import type { IEvents } from './contracts';

export class Events implements IEvents {
  private map = new Map<string, ((e: any) => void)[]>();
  on<K extends keyof EventMap>(k: K, f: (e: EventMap[K]) => void): () => void {
    let a = this.map.get(k as string);
    if (!a) this.map.set(k as string, (a = []));
    a.push(f);
    return () => { const i = a!.indexOf(f); if (i >= 0) a!.splice(i, 1); };
  }
  emit<K extends keyof EventMap>(k: K, e: EventMap[K]): void {
    const a = this.map.get(k as string);
    if (a) for (let i = 0; i < a.length; i++) a[i](e);
  }
}
