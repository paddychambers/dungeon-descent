// Minimal event bus. Perks, HUD, audio and modes listen; gameplay emits.
export class Events {
  constructor() { this.map = new Map(); }
  on(name, fn) {
    let list = this.map.get(name);
    if (!list) this.map.set(name, (list = []));
    list.push(fn);
    return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
  }
  emit(name, a, b, c) {
    const list = this.map.get(name);
    if (list) for (let i = 0; i < list.length; i++) list[i](a, b, c);
  }
}
