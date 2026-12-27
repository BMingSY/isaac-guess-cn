(() => {
  const { list, byKey, label } = IsaacSearch;
  const all = list.filter((x) => x.key[0] === "c" && !["c59", "c656"].includes(x.key));
  const trinkets = list.filter((x) => x.key[0] === "t");
  const poolModes = { item: "道具", trinket: "饰品", mixed: "混池" };
  const itemFilters = {
    all: "全部道具",
    high: "品质 3 及以上",
    four: "仅品质 4",
    active: "仅主动",
    passive: "仅被动",
    familiar: "仅跟班",
  };
  const sourceCounts = new Map();
  for (const x of all)
    for (const name of x.pools) sourceCounts.set(name, (sourceCounts.get(name) || 0) + 1);
  const sources = [...sourceCounts.keys()].sort((a, b) => sourceCounts.get(b) - sourceCounts.get(a));
  const attempts = [5, 8, 12],
    durations = [60, 120, 180],
    practiceDurations = [0, ...durations];
  const defaultRules = {
    mode: "item",
    filter: "all",
    pools: [],
    tries: 8,
    seconds: 120,
    hideIdClue: false,
  };
  const versions = ["重生", "胎衣", "胎衣+", "忏悔"];
  const day = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  function pool(filter) {
    if (filter === "high") return all.filter((x) => x.quality >= 3);
    if (filter === "four") return all.filter((x) => x.quality === 4);
    if (filter === "active") return all.filter((x) => x.kind === "主动");
    if (filter === "passive") return all.filter((x) => x.kind === "被动");
    if (filter === "familiar") return all.filter((x) => x.kind === "跟班");
    if (filter === "trinket") return trinkets;
    return all;
  }
  function poolFor({ mode, filter, pools }, category = mode) {
    if (mode === "mixed") mode = category;
    if (mode === "trinket") return trinkets;
    let items = pool(filter);
    if (pools.length) items = items.filter((x) => x.pools.some((p) => pools.includes(p)));
    return mode === "mixed" ? items.concat(trinkets) : items;
  }
  function normalizeRules(input = {}, { practice = false } = {}) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("规则格式错误");
    const { mode, filter, pools, tries, seconds, hideIdClue } = {
      ...defaultRules,
      seconds: practice ? 0 : defaultRules.seconds,
      ...input,
    };
    if (
      !Object.keys(poolModes).includes(mode) ||
      !Object.keys(itemFilters).includes(filter) ||
      !Array.isArray(pools) ||
      pools.some((p) => !sources.includes(p)) ||
      typeof hideIdClue !== "boolean" ||
      !attempts.includes(tries) ||
      !(practice ? practiceDurations : durations).includes(seconds)
    )
      throw Error("不支持的对局规则");
    const rules = {
      mode,
      filter: mode === "trinket" ? "all" : filter,
      pools: mode === "trinket" ? [] : [...new Set(pools)],
      tries,
      seconds,
      hideIdClue,
    };
    if (mode !== "trinket" && poolFor(rules, "item").length < 2)
      throw Error("请扩大道具范围，至少需要 2 件道具");
    return rules;
  }
  function drawTarget(items, mode, previous) {
    // Equal odds for the two categories even when a source has very few items.
    const category = mode === "mixed" ? (Math.random() < 0.5 ? "c" : "t") : null;
    const choices = items.filter((x) => x.key !== previous && (!category || x.key[0] === category));
    return choices[Math.floor(Math.random() * choices.length)].key;
  }
  function choose(filter, seed, previous) {
    const items = pool(filter).filter((x) => x.key !== previous);
    if (!seed) return items[Math.floor(Math.random() * items.length)].key;
    let n = 7;
    for (const c of seed) n = (Math.imul(n, 131) + c.charCodeAt(0)) >>> 0;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return items[(n >>> 0) % items.length].key;
  }
  const categoryOf = (key) => (key.startsWith("t") ? "trinket" : "item");
  // Replays predate both the effects (v1) and Chinese name length (v2) columns.
  const clueVersion = 2;
  function columns(key, { hideIdClue, version = clueVersion } = {}) {
    const heads =
      categoryOf(key) === "trinket"
        ? ["饰品", "效果", "触发条件"]
        : version === 0
          ? ["物品", "品质", "类型", "道具池", "标签"]
          : ["道具", "品质", "类型", "道具池", "效果", "标签"];
    heads.push("解锁", "版本");
    if (version >= 2) heads.push("中文名长度");
    if (!hideIdClue) heads.push("编号");
    return heads;
  }
  function compare(guess, target, { hideIdClue, version = clueVersion } = {}) {
    if (guess[0] !== target[0]) throw Error("请猜本轮指定的类别");
    const x = byKey.get(guess),
      y = byKey.get(target);
    const same = (v, w = x.key === y.key) => ({ v, c: w ? "yes" : "no" });
    const num = (a, b, delta = 1, v = a) => ({
      v: v + (a === b ? "" : a < b ? " ↑" : " ↓"),
      c: a === b ? "yes" : Math.abs(a - b) <= delta ? "near" : "no",
    });
    function overlap(a, b) {
      const match = a.filter((z) => b.includes(z)).length;
      return {
        v: a.length ? a.join(" · ") : "无",
        c: match === a.length && match === b.length ? "yes" : match ? "near" : "no",
      };
    }
    let clues;
    if (x.kind) {
      clues = [
        num(x.quality, y.quality, 1, "Q" + x.quality),
        same(x.kind, x.kind === y.kind),
        overlap(x.pools, y.pools),
        ...(version >= 1 ? [overlap(x.effects, y.effects)] : []),
        overlap(x.sets, y.sets),
      ];
    } else {
      clues = [overlap(x.effects, y.effects), overlap(x.triggers, y.triggers)];
    }
    return [
      same(label(x)),
      ...clues,
      same(x.unlock ? "需解锁" : "初始", x.unlock === y.unlock),
      num(versions.indexOf(x.ver), versions.indexOf(y.ver), 1, x.ver),
      ...(version >= 2 ? [num([...x.zh].length, [...y.zh].length)] : []),
      ...(hideIdClue ? [] : [num(x.id, y.id, 25)]),
    ];
  }
  globalThis.Game = {
    all,
    choose,
    day,
    pool,
    compare,
    columns,
    categoryOf,
    clueVersion,
    poolModes,
    itemFilters,
    sources,
    attempts,
    durations,
    practiceDurations,
    defaultRules,
    poolFor,
    normalizeRules,
    drawTarget,
  };
})();
