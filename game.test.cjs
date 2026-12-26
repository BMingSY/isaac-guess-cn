const assert = require("node:assert/strict");
const { makeServer } = require("./server.cjs");
const { choose, compare, pool } = Game;
for (const name of ["all", "active", "high", "four", "trinket"]) {
  const key = choose(name, "2026-12-24");
  assert.equal(key, choose(name, "2026-12-24"));
  assert.notEqual(key, choose(name, null, key));
  for (const x of pool(name)) {
    assert(compare(x.key, x.key).every((cell) => cell.c === "yes"));
    assert.equal(compare(x.key, key).length, Game.columns(key).length);
    assert(!JSON.stringify(compare(x.key, key)).includes("undefined"));
  }
}
assert(compare("c114", "c414").at(-1).v.endsWith("↑"));
assert.equal(compare("c114", "c414")[1].c, "near");
const server = makeServer();
server.listen(0, "127.0.0.1", async () => {
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (op, player = {}, args = {}) => {
    const res = await fetch(base + "/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...player, ...args, op }),
    });
    return res.json();
  };
  const orig = Game.choose;
  const time = Date.now;
  const random = Math.random;
  try {
    assert.equal((await fetch(base + "/.git/config")).status, 404);
    for (const path of [
      "",
      "icons.js",
      "engine.js",
      "catalog.js",
      "app.js",
      "style.css",
      "dungeon.svg",
      "paper.svg",
      "pixel-sc.woff2",
      "pixel-latin.woff2",
      "Trinket_sprite.png",
      "Collectibles_sprite.png",
      "mark.svg",
    ])
      assert.equal((await fetch(base + "/" + path)).status, 200);
    for (const bo of [1, 3, 5, 7]) {
      const a = await call("create", { bo });
      assert.match(a.id, /^[A-Z0-9]{6}$/);
      assert.equal((await call("state", a)).phase, "waiting");
      assert((await call("state", { id: a.id })).error);
      Math.random = () => 0;
      const b = await call("join", { id: a.id });
      assert((await call("join", { id: a.id })).error);
      const s = await call("guess", b, { no: 1, guess: "c114" });
      assert.equal(s.history.length, 1);
      assert(!s.answer);
      const other = await call("state", a);
      assert.equal(other.opponent, 1);
      assert.equal(other.history.length, 0);
      assert.deepEqual(other.opponentProgress, [compare("c114", "c1", "item").map((cell) => cell.c)]);
      assert(!other.replays && !other.answer);
      assert(!JSON.stringify(other).includes("c114"));
      assert((await call("guess", b, { no: 1, guess: "c114" })).error);
      await call("guess", a, { no: 1, guess: "c414" });
      const passed = await call("pass", b, { no: 1 });
      assert(passed.pass && !passed.replays && !JSON.stringify(passed).includes("c414"));
      assert(!(await call("replay", b)).replays);
      const draw = await call("pass", a, { no: 1 });
      assert.equal(draw.result, "平局");
      assert((await call("state", { id: a.id })).error);
      const replay = draw.replays[0];
      assert.equal(replay.answer, "c1");
      assert.equal(replay.winner, null);
      assert.deepEqual(
        replay.events.map((e) => [e.player, e.key]),
        [
          [1, "c114"],
          [0, "c414"],
          [1, null],
          [0, null],
        ],
      );
      const times = [0, ...replay.events.map((e) => e.at), replay.duration];
      assert.deepEqual(
        times,
        [...times].sort((x, y) => x - y),
      );
      assert.deepEqual(
        (await call("state", b)).replays[0].events,
        replay.events.map((e) => ({ ...e, player: 1 - e.player })),
      );
      let no = 1;
      for (let wins = 1; wins <= Math.ceil(bo / 2); wins++) {
        await call("next", a, { no });
        const next = await call("next", b, { no });
        no++;
        assert.equal(next.no, no);
        assert.deepEqual(next.opponentProgress, []);
        assert(!next.replays && !next.answer);
        const won = await call("guess", a, { no, guess: no % 2 ? "c1" : "c2" });
        assert.equal(won.replays.length, no);
        assert.deepEqual(won.replays[0], replay);
        assert.equal(won.replays.at(-1).winner, 0);
        assert.equal(won.replays.at(-1).events.length, 1);
        assert.equal(won.result, "本轮获胜");
        assert.equal(won.score[0], wins);
        assert.equal(won.over, wins > bo / 2);
        assert.equal((await call("state", b)).score[1], wins);
      }
      await call("leave", a);
      const final = await call("state", b);
      assert(final.over && final.phase === "ended");
      assert.equal(final.replays.at(-1).winner, 1);
    }
    const a = await call("create"),
      b = await call("join", { id: a.id });
    Date.now = () => time() + 121000;
    const timeout = await call("state", b);
    assert.equal(timeout.result, "平局");
    assert.equal(timeout.replays[0].duration, 120000);
    assert.deepEqual(timeout.replays[0].events, []);
    await call("next", a, { no: 1 });
    await call("next", b, { no: 1 });
    for (let i = 3; i < 11; i++) await call("guess", a, { no: 2, guess: "c" + i });
    const exhausted = await call("state", a);
    assert(exhausted.pass && !exhausted.replays && !exhausted.answer);
    await call("leave", b);
    const closed = await call("state", a);
    assert.equal(closed.phase, "closed");
    assert.deepEqual(closed.replays, timeout.replays);
    console.log("Solo, item and trinket clues, private room state, BO1/3/5/7 and timeout passed");
  } finally {
    Game.choose = orig;
    Date.now = time;
    Math.random = random;
    server.close();
  }
});
