// OrderLimit (research R22, data-model.md "Order count"): at most max orders accepted from one
// network address in any windowMs. Memory only: never written anywhere, empty after a restart
// (FR-A3-32 to -34). Times are ms since the epoch; a time counts while now - t < windowMs.
// ponytail: one process holds the count; a second instance would need a shared store.
export class OrderLimit {
  constructor({ max = 5, windowMs = 15 * 60 * 1000 } = {}) {
    this.max = max;
    this.windowMs = windowMs;
    this.byAddress = new Map(); // address → accepted times, oldest first
    this.sweptAt = -Infinity;
  }

  // Drops the address's old times (and the key when none are left); once per window, every
  // stale key too.
  allows(address, now) {
    if (now - this.sweptAt >= this.windowMs) {
      this.sweptAt = now;
      for (const [a, times] of this.byAddress) if (now - times.at(-1) >= this.windowMs) this.byAddress.delete(a);
    }
    const times = this.byAddress.get(address)?.filter((t) => now - t < this.windowMs) ?? [];
    if (times.length) this.byAddress.set(address, times);
    else this.byAddress.delete(address);
    return times.length < this.max;
  }

  record(address, now) {
    const times = this.byAddress.get(address);
    if (times) times.push(now);
    else this.byAddress.set(address, [now]);
  }

  // Takes one recorded time back out: the order it counted rolled back (plan, "The order limit").
  forget(address, now) {
    const times = this.byAddress.get(address);
    const i = times?.lastIndexOf(now) ?? -1;
    if (i >= 0) times.splice(i, 1);
    if (times?.length === 0) this.byAddress.delete(address);
  }
}
