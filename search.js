/* Search uses only local data. No user input is sent to a server. */
(() => {
  const norm = (raw) =>
    String(raw ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s.·'’"“”\-_#()!！：:]/gu, "");
  const list = globalThis.IsaacCatalog;
  const byKey = new Map(list.map((x) => [x.key, x]));
  const effectIndex = new Map(
    list.map((x) => [x, [x.effect, ...(x.effects || []), ...(x.triggers || [])].map(norm)]),
  );
  const index = new Map(
    list.map((x) => [
      x,
      [[x.zh, x.en], x.alt, x.py, x.initials].map((group) => group.map(norm).filter(Boolean)),
    ]),
  );
  function search(text, scope = "c", limit = 30, allowAliases = true) {
    const q = norm(text);
    if (!q) return [];
    const numeric = /^([ct]?)(\d+)$/.exec(q);
    const words = numeric
      ? []
      : String(text)
          .split(/[\s,，+]+/u)
          .map(norm)
          .filter(Boolean);
    const hits = [];
    for (const x of list) {
      if (scope && x.key[0] !== scope) continue;
      let score = numeric && (!numeric[1] || numeric[1] === x.key[0]) && +numeric[2] === x.id ? 0 : 99;
      const terms = index.get(x);
      for (let g = 0; g < terms.length; ++g) {
        if (!allowAliases && g === 1) continue;
        for (const term of terms[g]) {
          let at = term.indexOf(q);
          if (at < 0) continue;
          score = Math.min(score, (term === q ? 1 : at === 0 ? 6 : 11) + g);
        }
      }
      // Prefer names and aliases. All effect keywords must match the same item.
      if (score === 99 && words.length) {
        const effects = effectIndex.get(x);
        if (words.every((word) => effects.some((term) => term.includes(word)))) score = 20;
      }
      if (score < 99) hits.push({ x, score });
    }
    return hits
      .sort((a, b) => a.score - b.score || a.x.id - b.x.id)
      .slice(0, limit)
      .map((h) => h.x);
  }
  const variants = {
    c34: "主动",
    c59: "特殊",
    c120: "小",
    c121: "大",
    c550: "手柄",
    c551: "头部",
    c577: "主动",
    c656: "被动",
  };
  const label = (x) => x.zh + (variants[x.key] ? "（" + variants[x.key] + "）" : "");
  globalThis.IsaacSearch = { list, byKey, search, label, norm };
})();
