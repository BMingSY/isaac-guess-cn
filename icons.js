/* The two supplied 32px sheets use different numbering conventions. */
(() => {
  const { byKey } = IsaacSearch;
  const missing = [43, 61, 235, 587, 613, 620, 630, 648, 662, 666, 718];
  function locate(key) {
    const item = byKey.get(key);
    if (!item) return null;
    const { id } = item;
    const trinket = key[0] === "t";
    // Collectibles keep slot 0 empty and omit unused IDs. The trinket
    // atlas starts with T1, and retains the unused T47 position.
    if (trinket ? id > 189 : id > 732 || missing.includes(id)) return null;
    const index = trinket ? id - 1 : id - missing.filter((n) => n < id).length;
    return {
      file: trinket ? "Trinket_sprite.png" : "Collectibles_sprite.png",
      height: trinket ? 320 : 1280,
      x: (index % 20) * 32,
      y: Math.floor(index / 20) * 32,
    };
  }
  function slot(key) {
    const tile = locate(key);
    if (!tile) return "";
    const { x, y, file, height } = tile;
    return `<svg class="sprite" aria-hidden="true" data-item="${key}" viewBox="${x} ${y} 32 32" width="32" height="32" overflow="hidden"><image href="${file}" width="640" height="${height}"/></svg>`;
  }
  globalThis.ItemIcons = { locate, slot };
})();
