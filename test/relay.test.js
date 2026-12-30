import test from "node:test";
import assert from "node:assert/strict";
import {
  comparisonCode,
  identity,
  matches,
  sign,
  verify,
  fold,
  packet,
  read,
  frames,
} from "../src/relay.js";
const [a, b, c] = await Promise.all([identity(), identity(), identity()]);
const req = await sign(a, "Desk A", "need", "Gate 2", "Torches", 8, 1, "");
const x = await sign(b, "Desk B", "offer", req.id, 5);
const y = await sign(c, "Desk C", "offer", req.id, 5);
const receipt = await sign(a, "Desk A", "received", req.id, x.id);
const drop = await sign(b, "Desk B", "withdraw", req.id, x.id);
test("valid signatures cannot splice unrelated records into a QR", async () => {
  const forged = await sign(c, "Desk A", "received", req.id, x.id);
  for (const list of [[x], [req, x, y], [req, y, receipt], [req, x, forged]])
    await assert.rejects(read(packet(list)), /unauthorized/);
});
test("independent offers, duplicate scans and arbitrary packet order converge", () => {
  const list = [req, x, y, receipt, drop];
  const [card] = fold(list);
  assert.equal(card.excess, 2);
  assert.equal(card.arrived, 5);
  assert.equal(card.pledged, 5);
  for (let i = 0; i < 50; i++)
    assert.deepEqual(fold([...list, ...list].sort(() => Math.random() - 0.5)), [
      card,
    ]);
});
test("only requester can confirm and only supplier can withdraw", async () => {
  const fake = await sign(c, "Desk A", "received", req.id, x.id);
  const cancel = await sign(c, "Desk B", "withdraw", req.id, x.id);
  const [card] = fold([req, x, fake, cancel]);
  assert.equal(card.arrived, 0);
  assert.equal(card.pledged, 5);
  assert.equal(fold([req, x, drop])[0].open, 8);
});
test("carry, scan, receipt and restore", async () => {
  const list = [req, x, y, receipt];
  const [card] = fold(list);
  const result = (await Promise.all(frames(card, list).map(read))).flat();
  assert.deepEqual(fold(result), [card]);
  assert.deepEqual(await read(packet([req])), [req]);
  assert.equal(a.secret.extractable, false);
});
test("malformed, altered and overlong packets are rejected", async () => {
  await assert.rejects(
    verify(req.wire.split(".")[0] + "." + x.wire.split(".")[1]),
  );
  await assert.rejects(read("BR1:abc"));
  await assert.rejects(read("https://example.org"));
  await assert.rejects(sign(a, "B", "need", "site", "", 4, 0, ""));
  await assert.rejects(sign(a, "B", "offer", req.id, -2));
});

test("matching caps suggestions at unfulfilled need and my unreceived offer", async () => {
  const hill = await sign(
    a,
    "Desk A",
    "need",
    "Hill Camp",
    "torches",
    1,
    1,
    "",
  );
  const other = await sign(a, "Desk A", "need", "School", "Water", 9, 0, "");
  const list = [req, x, y, hill, other];
  assert.deepEqual(matches(fold(list), b.pub).get(req.id), [
    { destination: hill.id, site: "Hill Camp", qty: 1 },
  ]);
  assert.equal(matches(fold([...list, receipt]), b.pub).size, 0);
  assert.equal(matches(fold([...list, drop]), b.pub).size, 0);
  assert.equal(matches(fold(list), a.pub).size, 0);
});
test("a final short delivery reopens the gap and survives QR replay", async () => {
  const short = await sign(a, "Desk A", "short", req.id, x.id, 3);
  const list = [req, x, short, drop];
  for (const facts of [list, [...list, ...list].reverse()]) {
    const [card] = fold(facts);
    assert.deepEqual([card.arrived, card.open, card.pledged], [3, 5, 0]);
    const [copy] = fold(await read(frames(card, facts)[0]));
    assert.deepEqual(copy, card);
  }
  for (const [key, n] of [
    [b, 3],
    [a, 6],
    [a, 5],
  ]) {
    const invalid = await sign(key, "Desk", "short", req.id, x.id, n);
    await assert.rejects(read(packet([req, x, invalid])));
    assert.equal(fold([req, x, invalid])[0].arrived, 0);
  }
});

test("desk comparison ignores order and repeats but detects a missing receipt or different supplier", async () => {
  const before = await comparisonCode([req, x]);
  assert.equal(before, await comparisonCode([x, req, x]));
  assert.notEqual(before, await comparisonCode([req, y]));
  assert.notEqual(before, await comparisonCode([req, x, receipt]));
  assert.equal(
    await comparisonCode([req, x, receipt]),
    await comparisonCode([receipt, x, req]),
  );
});
