(() => {
  const { list, byKey, label } = IsaacSearch;
  const all = list.filter((x) => x.key[0] === "c" && !["c59", "c656"].includes(x.key));
  const versions = ["重生", "胎衣", "胎衣+", "忏悔"];
  const day = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  function pool(filter) {
    if (filter === "high") return all.filter((x) => x.quality >= 3);
    if (filter === "four") return all.filter((x) => x.quality === 4);
    if (filter === "active") return all.filter((x) => x.kind === "主动");
    if (filter === "trinket") return list.filter((x) => x.key[0] === "t");
    return all;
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
  const names = ["物品", "品质", "类型", "道具池", "标签", "解锁", "版本", "编号"];
  const trinket = ["饰品", "中文名长度", "英文名长度", "解锁", "版本", "编号"];
  const columns = (key) => (key.startsWith("t") ? trinket : names);
  function compare(guess, target) {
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
    return [
      same(label(x)),
      ...(guess.startsWith("c")
        ? [
            num(x.quality, y.quality, 1, "Q" + x.quality),
            same(x.kind, x.kind === y.kind),
            overlap(x.pools, y.pools),
            overlap(x.sets, y.sets),
          ]
        : [num([...x.zh].length, [...y.zh].length), num([...x.en].length, [...y.en].length)]),
      same(x.unlock ? "需解锁" : "初始", x.unlock === y.unlock),
      num(versions.indexOf(x.ver), versions.indexOf(y.ver), 1, x.ver),
      num(x.id, y.id, 25),
    ];
  }
  globalThis.Game = { all, choose, day, pool, compare, columns };
})();
