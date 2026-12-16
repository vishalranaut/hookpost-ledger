type RecordState = {
  id: string;
  customer: string;
  payload: string;
  attempts: number;
  due: number;
  token: number;
  done: boolean;
};
export class Outbox {
  private rows = new Map<string, RecordState>();
  // Map order determines customer turns. Set order preserves each customer's FIFO.
  private pending = new Map<string, Set<RecordState>>();
  private now = 0;
  private seq = 0;

  private track(row: RecordState) {
    let queue = this.pending.get(row.customer);
    if (!queue) {
      queue = new Set();
      this.pending.set(row.customer, queue);
    }
    queue.add(row);
  }

  private rotate(customer: string) {
    const queue = this.pending.get(customer);
    if (!queue) return;
    this.pending.delete(customer);
    this.pending.set(customer, queue);
  }

  enqueue(id: string, customer: string, payload: string) {
    if (!id || !customer) throw Error("missing key");
    const r = this.rows.get(id);
    if (r) {
      if (customer !== r.customer || payload !== r.payload)
        throw Error("conflicting key");
      return false;
    }
    const row = {
      id,
      customer,
      payload,
      attempts: 0,
      due: this.now,
      token: 0,
      done: false,
    };
    this.rows.set(id, row);
    this.track(row);
    return true;
  }
  tick(t: number) {
    if (!Number.isSafeInteger(t) || t < this.now || t > 1e14)
      throw Error("invalid time");
    this.now = t;
  }
  claim(limit = 16, ttl = 30) {
    if (
      !Number.isSafeInteger(limit) ||
      limit <= 0 ||
      !Number.isSafeInteger(ttl) ||
      ttl < 1 ||
      ttl > 86400
    )
      throw Error("invalid limits");
    const out: RecordState[] = [];
    for (const queue of this.pending.values()) {
      const r = queue.values().next().value;
      if (!r || r.due > this.now) continue;
      r.token = ++this.seq;
      r.attempts++;
      r.due = this.now + ttl;
      out.push({ ...r });
      if (out.length === limit) break;
    }
    // Rotate after traversal so one claim cannot revisit a customer.
    for (const r of out) this.rotate(r.customer);
    return out;
  }
  settle(id: string, token: number, ok: boolean) {
    const r = this.rows.get(id);
    if (!r || !r.token || r.token !== token || r.done || r.due <= this.now)
      throw Error("stale receipt");
    r.token = 0;
    r.done = ok;
    if (ok) {
      const queue = this.pending.get(r.customer)!;
      queue.delete(r);
      if (!queue.size) this.pending.delete(r.customer);
    } else {
      const cap = 2 ** Math.min(12, r.attempts);
      r.due = this.now + Math.floor(cap / 2) + (token % (cap / 2));
    }
  }
  snapshot() {
    return JSON.stringify({
      now: this.now,
      seq: this.seq,
      rows: [...this.rows],
      customerOrder: [...this.pending.keys()],
    });
  }
  static recover(trusted: string) {
    const s = JSON.parse(trusted);
    const q = new Outbox();
    q.tick(s.now);
    q.seq = s.seq;
    q.rows = new Map(s.rows);
    // Old snapshots only have rows. Their first pending rows define the order.
    for (const row of q.rows.values()) if (!row.done) q.track(row);
    for (const customer of s.customerOrder ?? []) q.rotate(customer);
    return q;
  }
}
