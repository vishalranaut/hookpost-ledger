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
  private now = 0;
  private seq = 0;
  enqueue(id: string, customer: string, payload: string) {
    if (!id || !customer) throw Error("missing key");
    const r = this.rows.get(id);
    if (r) {
      if (customer !== r.customer || payload !== r.payload)
        throw Error("conflicting key");
      return false;
    }
    this.rows.set(id, {
      id,
      customer,
      payload,
      attempts: 0,
      due: this.now,
      token: 0,
      done: false,
    });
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
    const seen = new Set<string>(),
      out: RecordState[] = [];
    for (const r of this.rows.values()) {
      if (r.done || seen.has(r.customer)) continue;
      seen.add(r.customer);
      if (r.due > this.now) continue;
      r.token = ++this.seq;
      r.attempts++;
      r.due = this.now + ttl;
      out.push({ ...r });
      if (out.length === limit) break;
    }
    return out;
  }
  settle(id: string, token: number, ok: boolean) {
    const r = this.rows.get(id);
    if (!r || !r.token || r.token !== token || r.done || r.due <= this.now)
      throw Error("stale receipt");
    r.token = 0;
    r.done = ok;
    if (!ok) {
      const cap = 2 ** Math.min(12, r.attempts);
      r.due = this.now + Math.floor(cap / 2) + (token % (cap / 2));
    }
  }
  snapshot() {
    return JSON.stringify({
      now: this.now,
      seq: this.seq,
      rows: [...this.rows],
    });
  }
  static recover(trusted: string) {
    const s = JSON.parse(trusted);
    const q = new Outbox();
    q.tick(s.now);
    q.seq = s.seq;
    q.rows = new Map(s.rows);
    return q;
  }
}
