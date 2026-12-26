const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
require("./catalog.js");
require("./search.js");
require("./engine.js");
require("./icons.js");
const { locate, slot } = ItemIcons;
const { list, search } = IsaacSearch;
const hashes = {
  "Collectibles_sprite.png": "78d604f82a5e0a0a7b858c7a7943b7f3a1be2a6ce6552d8c5e5875396d6b758b",
  "Trinket_sprite.png": "56ad4c4ee24ded48fe4f705811635bbe20935f464387fcf14a41eb4cd58a527b",
};
for (const [file, hash] of Object.entries(hashes)) {
  const data = fs.readFileSync(require("node:path").join(__dirname, file));
  assert.equal(createHash("sha256").update(data).digest("hex"), hash);
  assert.equal(data.readUInt32BE(16), 640);
  assert.equal(data.readUInt32BE(20), file.startsWith("T") ? 320 : 1280);
}
// These fixed offsets cover the breaks in the C sequence, the reserved T47
// position, and both ends of each sheet.
for (const [key, xy] of Object.entries({
  c1: [32, 0],
  c44: [96, 64],
  c59: [576, 64],
  c62: [0, 96],
  c105: [96, 160],
  c114: [384, 160],
  c249: [192, 384],
  c414: [352, 640],
  c588: [128, 928],
  c614: [288, 960],
  c621: [480, 960],
  c631: [128, 992],
  c649: [32, 1024],
  c656: [256, 1024],
  c663: [448, 1024],
  c667: [544, 1024],
  c719: [256, 1120],
  c732: [32, 1152],
  t1: [0, 0],
  t46: [160, 64],
  t48: [224, 64],
  t114: [416, 160],
  t189: [256, 288],
})) {
  const tile = locate(key);
  assert.deepEqual([tile.x, tile.y], xy, key);
  assert(slot(key).includes('viewBox="' + xy.join(" ") + ' 32 32"'));
}
const cells = new Set();
for (const kind of ["c", "t"]) {
  let next = kind === "c" ? 1 : 0;
  for (const x of list.filter((x) => x.key[0] === kind).sort((a, b) => a.id - b.id)) {
    if (kind === "t" && next === 46) next++;
    const { file, x: left, y, height } = locate(x.key);
    assert.equal(file, kind === "c" ? "Collectibles_sprite.png" : "Trinket_sprite.png");
    assert.equal((left + 20 * y) / 32, next++, x.key);
    assert(left >= 0 && y >= 0 && left + 32 <= 640 && y + 32 <= height);
    assert(slot(x.key).includes('href="' + file + '"'));
    cells.add([file, left, y].join());
  }
}
assert.equal(cells.size, 909);
const playable = [...Game.all, ...Game.pool("trinket")];
assert.equal(playable.filter((x) => slot(x.key)).length, 907);
for (const key of ["c0", "c43", "c718", "t47", "t190", "c733", "other"]) assert.equal(slot(key), "");
for (const [q, k] of Object.entries({ 妈刀: "c114", 金选: "c414", 白选: "c249", 口水币: "t1" })) {
  assert.equal(slot(search(q, k[0])[0].key), slot(k));
}
console.log("Verified both sprite sheets, 909 distinct cells and all 907 playable entries.");
