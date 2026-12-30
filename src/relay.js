// Signed facts travel intact. Their order of arrival never decides who gets credit.
const enc = new TextEncoder(),
  dec = new TextDecoder("utf-8", { fatal: true });
export const b64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
export function unpack(s) {
  if (typeof s !== "string" || !/^[\w-]+$/.test(s))
    throw Error("Invalid encoding");
  const bytes = Uint8Array.from(
    atob(s.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.charCodeAt(0),
  );
  if (b64(bytes) !== s) throw Error("Invalid encoding");
  return bytes;
}
export const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
const algorithm = { name: "ECDSA", namedCurve: "P-256" };
const signing = { name: "ECDSA", hash: "SHA-256" };
export async function identity() {
  const keys = await crypto.subtle.generateKey(algorithm, false, [
    "sign",
    "verify",
  ]);
  return {
    secret: keys.privateKey,
    pub: b64(await crypto.subtle.exportKey("raw", keys.publicKey)),
  };
}
const word = (s, n) =>
  typeof s === "string" &&
  s.trim() === s &&
  s.length > 0 &&
  enc.encode(s).length <= n &&
  !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(s);
const ref = (s) =>
  typeof s === "string" && s.length === 22 && unpack(s).length === 16;
const qty = (n) => Number.isInteger(n) && n >= 1 && n <= 9999;
export function schema(a) {
  if (!Array.isArray(a)) return false;
  const [version, kind, pub, nonce, at, desk, x, y, z, u, note] = a;
  if (
    version !== 1 ||
    typeof pub !== "string" ||
    pub.length !== 87 ||
    typeof nonce !== "string" ||
    nonce.length !== 16 ||
    unpack(nonce).length !== 12 ||
    !Number.isSafeInteger(at) ||
    at < 1 ||
    at >= 4102444800000 ||
    !word(desk, 32)
  )
    return false;
  switch (kind) {
    case "need":
      return (
        a.length === 11 &&
        word(x, 56) &&
        word(y, 44) &&
        qty(z) &&
        [0, 1].includes(u) &&
        (note === "" || word(note, 100))
      );
    case "offer":
      return a.length === 8 && ref(x) && qty(y);
    case "short":
      return a.length === 9 && ref(x) && ref(y) && qty(z);
    case "received":
    case "withdraw":
      return a.length === 8 && ref(x) && ref(y);
    default:
      return false;
  }
}
export async function sign(id, desk, kind, ...args) {
  const a = [1, kind, id.pub, random(12), Date.now(), desk, ...args];
  if (!schema(a))
    throw Error(
      "Check the fields. Use short labels, whole quantities and no line breaks.",
    );
  const bytes = enc.encode(JSON.stringify(a));
  const sig = await crypto.subtle.sign(signing, id.secret, bytes);
  return verify(b64(bytes) + "." + b64(sig));
}
export async function verify(wire) {
  if (
    typeof wire !== "string" ||
    wire.length > 850 ||
    wire.split(".").length !== 2
  )
    throw Error("Invalid packet");
  const [body, s] = wire.split("."),
    bytes = unpack(body),
    sig = unpack(s);
  const a = JSON.parse(dec.decode(bytes));
  if (
    !schema(a) ||
    sig.length !== 64 ||
    JSON.stringify(a) !== dec.decode(bytes)
  )
    throw Error("Invalid packet structure");
  const [, kind, pub, , at, desk, x, y, z, u, note] = a;
  const key = await crypto.subtle.importKey(
    "raw",
    unpack(pub),
    algorithm,
    false,
    ["verify"],
  );
  if (!(await crypto.subtle.verify(signing, key, sig, bytes)))
    throw Error("Signature does not match");
  const id = b64((await crypto.subtle.digest("SHA-256", bytes)).slice(0, 16));
  const f = { id, kind, pub, at, desk, wire, root: kind === "need" ? id : x };
  if (kind === "need")
    return { ...f, site: x, item: y, qty: z, urgent: u, note };
  if (kind === "offer") return { ...f, qty: y };
  if (kind === "short") return { ...f, offer: y, qty: z };
  return { ...f, offer: y };
}
export function fold(facts) {
  const all = new Map(facts.map((f) => [f.id, f]));
  const cards = [];
  const ordered = [...all.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const status = new Map();
  for (const f of ordered) {
    if (!f.offer) continue;
    const offer = all.get(f.offer),
      source = all.get(f.root);
    if (
      offer?.kind !== "offer" ||
      source?.kind !== "need" ||
      offer.root !== f.root
    )
      continue;
    const prior = status.get(offer.id);
    if (
      f.pub === source.pub &&
      (f.kind === "received" || (f.kind === "short" && f.qty < offer.qty))
    ) {
      const count = f.kind === "received" ? offer.qty : f.qty;
      if (!prior?.count || count > prior.count)
        status.set(offer.id, { state: "received", count, record: f.id });
    }
    if (f.kind === "withdraw" && f.pub === offer.pub && !prior)
      status.set(offer.id, { state: "withdrawn", record: f.id });
  }
  const offers = new Map();
  for (const f of ordered)
    if (f.kind === "offer") {
      if (!offers.has(f.root)) offers.set(f.root, []);
      offers
        .get(f.root)
        .push({ ...f, ...(status.get(f.id) || { state: "promised" }) });
    }
  for (const f of ordered)
    if (f.kind === "need") {
      const list = offers.get(f.id) || [];
      const sum = (state) =>
        list
          .filter((o) => o.state === state)
          .reduce((a, o) => a + (o.count ?? o.qty), 0);
      const arrived = sum("received"),
        pledged = sum("promised");
      cards.push({
        ...f,
        offers: list,
        arrived,
        pledged,
        open: Math.max(0, f.qty - arrived - pledged),
        excess: Math.max(0, arrived + pledged - f.qty),
      });
    }
  return cards.sort((a, b) => b.urgent - a.urgent || b.at - a.at);
}
export const packet = (list) => "BR1:" + list.map((f) => f.wire).join("~");
// Local suggestions only. Reserve each candidate shortage once, in desk priority order.
export function matches(cards, pub) {
  const norm = (value) => value.trim().toLowerCase().replace(/\s+/g, " ");
  const available = new Map(cards.map((c) => [c.id, c.open]));
  const result = new Map();
  for (const source of cards) {
    if (!source.excess) continue;
    const own = source.offers
      .filter((o) => o.pub === pub && o.state === "promised")
      .reduce((total, o) => total + (o.count ?? o.qty), 0);
    let spare = Math.min(own, source.excess);
    for (const dest of cards) {
      if (!spare) break;
      const needed = available.get(dest.id);
      if (
        !needed ||
        dest.pub === pub ||
        norm(dest.site) === norm(source.site) ||
        norm(dest.item) !== norm(source.item)
      )
        continue;
      const qty = Math.min(needed, spare);
      if (!result.has(source.id)) result.set(source.id, []);
      result
        .get(source.id)
        .push({ destination: dest.id, site: dest.site, qty });
      available.set(dest.id, needed - qty);
      spare -= qty;
    }
  }
  return result;
}
export async function read(s) {
  if (
    typeof s !== "string" ||
    s.length > 2600 ||
    !s.startsWith("BR1:") ||
    s.split("~").length > 3
  )
    throw Error("Not a BLACKOUT packet");
  const list = await Promise.all(s.slice(4).split("~").map(verify));
  const [need, offer, action] = list;
  if (
    need.kind !== "need" ||
    (offer &&
      (offer.kind !== "offer" ||
        offer.root !== need.id ||
        offer.pub === need.pub)) ||
    (action &&
      (action.root !== need.id ||
        action.offer !== offer.id ||
        !(
          ((action.kind === "received" ||
            (action.kind === "short" && action.qty < offer.qty)) &&
            action.pub === need.pub) ||
          (action.kind === "withdraw" && action.pub === offer.pub)
        )))
  )
    throw Error("Packet contains unrelated or unauthorized records");
  return list;
}
export function frames(card, facts) {
  const out = [];
  for (const offer of card.offers) {
    const receipt = facts.find((f) => f.id === offer.record);
    out.push(packet(receipt ? [card, offer, receipt] : [card, offer]));
  }
  return out.length ? out : [packet([card])];
}

// A quick, order-independent comparison for operators, never an authorization check.
export async function comparisonCode(records) {
  const ids = [...new Set(records.map((record) => record.id))].sort();
  const bytes = new TextEncoder().encode(JSON.stringify(ids));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest.slice(0, 6), (byte) =>
    byte.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase()
    .match(/.{4}/g)
    .join(" ");
}
