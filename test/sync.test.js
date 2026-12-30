import assert from "node:assert/strict";
import test from "node:test";
import { keys } from "../src/sync.js";
import { sign, identity, random } from "../src/relay.js";
test("independent desks can open the same channel, random nonces, separated access key", async () => {
  const seed = random(32),
    a = await keys(seed),
    b = await keys(seed),
    other = await keys(random(32));
  const f = await sign(
    await identity(),
    "Desk",
    "need",
    "Gate",
    "Cable",
    5,
    1,
    "",
  );
  const first = await a.seal(f),
    next = await b.seal(f);
  assert.notEqual(a.auth, seed);
  assert.notEqual(first.data, next.data);
  assert.equal(first.tag, next.tag);
  assert.deepEqual(await b.open(first), f);
  await assert.rejects(other.open(first));
  await assert.rejects(a.open({ ...first, tag: random(32) }));
});
