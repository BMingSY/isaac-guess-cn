const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { makeServer } = require("./server.cjs");
const { roomRules, roomPool, roomTarget, compare, columns } = Game;

async function setup(t) {
  const server = makeServer({ publicOrigin: null }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return async (op, player = {}, args = {}) => {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...player, op, ...args }),
    });
    return res.json();
  };
}

test("source filters form a union, intersect the preset and never restrict trinkets", () => {
  const pools = ["天使房", "恶魔房", "天使房"];
  const rules = roomRules({ mode: "mixed", filter: "high", pools });
  assert.deepEqual(rules.pools, pools.slice(0, 2));
  const items = roomPool(rules);
  assert.deepEqual(items, [
    ...Game.all.filter((x) => x.quality >= 3 && x.pools.some((p) => pools.includes(p))),
    ...Game.pool("trinket"),
  ]);
  assert.deepEqual(roomPool(roomRules()), Game.all);
  assert.deepEqual(roomPool(roomRules({ mode: "trinket", pools })), Game.pool("trinket"));
  for (const name of Game.sources) {
    const choices = roomPool(roomRules({ pools: [name] }));
    assert(choices.length >= 2 && choices.every((x) => x.pools.includes(name)));
  }
  for (const filter of Object.keys(Game.roomFilters)) {
    assert.deepEqual(roomPool(roomRules({ filter })), Game.pool(filter));
  }
});

test("room configuration and out-of-pool guesses are checked on the server", async (t) => {
  const rpc = await setup(t);
  for (const rules of [
    null,
    [],
    { mode: "random" },
    { filter: "constructor" },
    { pools: ["未知"] },
    { pools: "商店" },
    { tries: 6 },
    { seconds: 0 },
    { hideIdClue: "false" },
    { hideIdClue: 1 },
    { pools: ["星象房"], filter: "active" },
  ])
    assert((await rpc("create", {}, { rules })).error);
  const rules = roomRules({ pools: ["星象房"], seconds: 60, tries: 5 });
  assert.equal(rules.hideIdClue, false);
  const a = await rpc("create", {}, { rules });
  assert.deepEqual((await rpc("state", a)).rules, rules);
  const b = await rpc("join", { id: a.id }, { rules: { mode: "mixed" } });
  const state = await rpc("state", b);
  assert.deepEqual(state.rules, rules);
  assert(state.remaining > 0 && state.remaining <= 60000);
  for (const guess of ["c1", "t1", "c59", "c656"])
    assert((await rpc("guess", b, { no: 1, guess })).error);
  assert.deepEqual((await rpc("state", a)).opponentProgress, []);
  const stateTime = Date.now();
  t.mock.method(Date, "now", () => stateTime + 61000);
  const ended = await rpc("state", a);
  assert.equal(ended.replays[0].duration, 60000);
  assert(roomPool(rules).some((x) => x.key === ended.answer));
});

test("duel clues reflect effects and triggers, with the original solo boards preserved", () => {
  assert.deepEqual(columns("item"), [
    "道具",
    "品质",
    "类型",
    "道具池",
    "效果",
    "标签",
    "解锁",
    "版本",
    "编号",
  ]);
  assert.deepEqual(columns("trinket"), ["饰品", "效果", "触发条件", "解锁", "版本", "编号"]);
  assert.equal(columns("c1").length, 8);
  assert.equal(columns("t1")[1], "中文名长度");
  for (const x of IsaacSearch.list) {
    assert(x.effect && !/[{}[\]<>]/.test(x.effect), x.key);
    assert(x.effects.length && x.effects.every(Boolean), x.key);
    if (x.key.startsWith("t")) assert(x.triggers.length && x.triggers.every(Boolean), x.key);
  }
  assert.deepEqual(compare("t49", "t1", "trinket").slice(1, 3), [
    { v: "掉落 · 心", c: "near" },
    { v: "捡硬币", c: "no" },
  ]);
  assert.deepEqual(compare("t8", "t1", "trinket").slice(1, 3), [
    { v: "无敌", c: "no" },
    { v: "受伤", c: "yes" },
  ]);
  assert.equal(compare("c1", "c2", "item")[4].c, "near");
  assert.equal(compare("c1", "c32", "item")[4].c, "yes");
  assert.throws(() => compare("c1", "t1", "trinket"));
});

test("a mixed room announces each roll, restricts guesses and replays the correct columns", async (t) => {
  const rpc = await setup(t);
  let draw = 0;
  t.mock.method(Math, "random", () => draw);
  const rules = roomRules({ mode: "mixed" });
  const items = roomPool(rules);
  assert.equal(roomTarget(items, "mixed", "c1"), "c2");
  const a = await rpc("create", {}, { rules });
  assert(!("category" in (await rpc("state", a))));
  const b = await rpc("join", { id: a.id });
  for (const [no, category, guess, wrong] of [
    [1, "item", "c2", "t1"],
    [2, "trinket", "t1", "c1"],
  ]) {
    if (no === 2) {
      draw = 0.5;
      await rpc("next", a, { no: 1 });
      await rpc("next", b, { no: 1 });
    }
    const target = roomTarget(items, "mixed");
    assert.notEqual(roomTarget(items, "mixed", target), target);
    const allowed = roomPool(rules, category);
    assert(allowed.every((x) => x.key[0] === guess[0]));
    for (const x of allowed) {
      const cells = compare(x.key, target, category);
      assert.equal(cells.length, columns(category).length);
      assert.equal(
        cells.every((c) => c.c === "yes"),
        x.key === target,
      );
      assert(!JSON.stringify(cells).match(/undefined|NaN/));
    }
    const state = await rpc("state", a);
    assert.equal(state.category, category);
    assert.equal(state.rules.mode, "mixed");
    assert.equal((await rpc("state", b)).category, category);
    assert((await rpc("guess", b, { no, guess: wrong })).error);
    const mine = await rpc("guess", b, { no, guess });
    assert.deepEqual(mine.history, [{ key: guess, cells: compare(guess, target, category) }]);
    const other = await rpc("state", a);
    assert.deepEqual(other.opponentProgress, [mine.history[0].cells.map((c) => c.c)]);
    assert(!other.answer && !other.replays && !JSON.stringify(other).includes('"' + guess + '"'));
    const result = await rpc("guess", a, { no, guess: target });
    assert.equal(result.answer, target);
    assert.deepEqual(
      result.replays.map((r) => r.mode),
      ["item", "trinket"].slice(0, no),
    );
    assert(!(await rpc("state", b, { no, haveReplay: true })).replays);
    assert((await rpc("state", b, { no: no - 1, haveReplay: true })).replays);
  }
});

test("hiding the ID removes its clue and color for both players and in replay", async (t) => {
  const rpc = await setup(t);
  let draw = 0;
  t.mock.method(Math, "random", () => draw);
  for (const [mode, category, guess] of [
    ["item", "item", "c114"],
    ["trinket", "trinket", "t8"],
    ["mixed", "item", "c2"],
    ["mixed", "trinket", "t1"],
  ]) {
    draw = mode === "mixed" && category === "trinket" ? 0.5 : 0;
    const rules = roomRules({ mode, hideIdClue: true });
    const target = roomTarget(roomPool(rules), mode);
    const a = await rpc("create", {}, { rules });
    assert.equal((await rpc("state", a)).rules.hideIdClue, true);
    const b = await rpc("join", { id: a.id }, { rules: { hideIdClue: false } });
    const mine = await rpc("guess", b, { no: 1, guess, hideIdClue: false });
    const other = await rpc("state", a);
    assert.equal(mine.rules.hideIdClue, true);
    const expected = compare(guess, target, category).slice(0, -1);
    assert.deepEqual(columns(category, mine.rules), columns(category).slice(0, -1));
    assert.equal(expected.length, category === "item" ? 8 : 5);
    assert.deepEqual(mine.history, [{ key: guess, cells: expected }]);
    assert.deepEqual(other.opponentProgress, [expected.map((cell) => cell.c)]);
    assert(!other.answer && !other.replays);
    const won = await rpc("guess", a, { no: 1, guess: target });
    assert.equal(won.history[0].cells.length, expected.length);
    const replay = (await rpc("state", b)).replays[0];
    assert.equal(replay.hideIdClue, true);
    assert.deepEqual(compare(guess, replay.answer, replay.mode, replay), expected);
    assert(!columns(replay.mode, replay).includes("编号"));
  }
});

test("trinket duels have six columns and exhaust the configured number of guesses", async (t) => {
  t.mock.method(Math, "random", () => 0);
  const rpc = await setup(t);
  const a = await rpc("create", {}, { rules: { mode: "trinket", tries: 5 } });
  const b = await rpc("join", { id: a.id });
  assert((await rpc("guess", a, { no: 1, guess: "c1" })).error);
  for (let i = 2; i <= 6; i++) {
    const r = await rpc("guess", a, { no: 1, guess: "t" + i });
    assert.equal(r.pass, i === 6);
    assert.equal(r.history.at(-1).cells.length, 6);
  }
  const state = await rpc("state", b);
  assert.deepEqual(
    state.opponentProgress.map((row) => row.length),
    [6, 6, 6, 6, 6],
  );
  assert(!state.replays);
  const end = await rpc("guess", b, { no: 1, guess: "t1" });
  assert.equal(end.replays[0].tries, 5);
  assert.equal(end.replays[0].winner, 0);
});

test("unanimous cancellable rematch, fresh score, same rules, isolated actions and replays", async (t) => {
  t.mock.method(Math, "random", () => 0);
  const rpc = await setup(t);
  const rules = roomRules({ mode: "trinket", tries: 12, seconds: 180, hideIdClue: true });
  const a = await rpc("create", { bo: 1, rules });
  const b = await rpc("join", { id: a.id });
  const first = { no: 1, match: 1 },
    yes = { ...first, wanted: true };
  assert(!(await rpc("rematch", a, yes)).rematch);
  const won = await rpc("guess", a, { ...first, guess: "t1" });
  assert(won.over && !won.rematch.voted);
  assert((await rpc("rematch", { id: a.id }, yes)).error);
  assert((await rpc("rematch", a, yes)).rematch.voted);
  assert.equal((await rpc("rematch", a, yes)).match, 1);
  assert((await rpc("state", b)).rematch.otherVoted);
  await rpc("rematch", a, { ...yes, wanted: false });
  assert(!(await rpc("rematch", b, yes)).rematch.otherVoted);
  const newMatch = await rpc("rematch", a, yes);
  assert.equal(newMatch.id, a.id);
  assert.equal(newMatch.bo, 1);
  assert.deepEqual(newMatch.rules, rules);
  assert.equal(newMatch.match, 2);
  assert.equal(newMatch.no, 1);
  assert.equal(newMatch.phase, "playing");
  assert(!newMatch.pass && !newMatch.otherPass && !newMatch.answer && !newMatch.replays);
  assert.deepEqual(newMatch.score, [0, 0]);
  assert.deepEqual(newMatch.history, []);
  assert.deepEqual(newMatch.opponentProgress, []);
  assert(newMatch.remaining > 175000);
  await rpc("pass", a, first);
  await rpc("guess", b, { ...first, guess: "t2" });
  const stale = await rpc("guess", b, { no: 1, guess: "t2" });
  assert(!stale.otherPass && !stale.history.length);
  const second = await rpc("guess", b, { match: 2, no: 1, guess: "t2" });
  assert(second.over && !second.rematch.voted);
  assert.equal(second.history[0].cells.length, 5);
  assert(second.replays.every((round) => round.hideIdClue));
  assert.deepEqual(
    second.replays.map((r) => [r.match, r.no, r.winner]),
    [
      [1, 1, 1],
      [2, 1, 0],
    ],
  );
  assert(!(await rpc("rematch", b, yes)).rematch.voted);
  await Promise.all([a, b].map((p) => rpc("rematch", p, { ...yes, match: 2 })));
  assert.equal((await rpc("state", b)).match, 3);
});

test("a stale vote expires and leaving after a win preserves the result but disables rematches", async (t) => {
  const rpc = await setup(t);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  t.mock.method(Math, "random", () => 0);
  const a = await rpc("create", { bo: 1 });
  const b = await rpc("join", { id: a.id });
  const yes = { match: 1, no: 1, wanted: true };
  await rpc("guess", a, { no: 1, guess: "c1" });
  await rpc("rematch", b, yes);
  now += 31000;
  const waiting = await rpc("rematch", a, yes);
  assert(waiting.over && waiting.rematch.offline && !waiting.rematch.otherVoted);
  await rpc("leave", b);
  const last = await rpc("rematch", a, yes);
  assert(last.over && last.rematch.left && !last.rematch.voted);
  assert.equal(last.answer, "c1");
});
