const assert = require("node:assert/strict");
const { deflateRawSync } = require("node:zlib");
require("./catalog.js");
require("./search.js");
const { resolve, collect, unpack, sample, palette } = require("./icons.js");

for (const item of IsaacCatalog) {
  assert.equal(resolve(item.key.toUpperCase() + ".PNG"), item.key);
  const group = item.key[0] === "c" ? "collectibles" : "trinkets";
  assert.equal(resolve(group + "/" + item.id + ".png"), item.key);
  assert.equal(resolve(group + "_" + String(item.id).padStart(3, "0") + "_test.png"), item.key);
}
for (const [name, key] of Object.entries({
  "gfx/items/collectibles/collectibles_114_momsknife.png": "c114",
  "Mom's Knife.png": "c114",
  "妈刀.png": "c114",
  "金选.webp": "c414",
  "白选.png": "c249",
  "trinket_001_swallowedpenny.png": "t1",
  "T114.PNG": "t114",
  "collectibles\\114.png": "c114",
  "Collectible_More_Options_icon.png": "c414",
  "114.png": null,
  "怪异蘑菇.png": null,
  "C114_more_options.png": null,
  "c800.png": null,
  "__MACOSX/C114.png": null,
  "c114.js": null,
}))
  assert.equal(resolve(name), key, name);
assert.equal(resolve("114.png", "t"), "t114");
assert.equal(resolve("114.png", "c"), "c114");
assert.equal(sample.length, 21);
assert(sample.every((s) => s.length === 20 && [...s].every((x) => palette[x])));

// Small in-memory archive. Exercise both uncompressed and DEFLATE entries.
function archive() {
  const content = [],
    central = [];
  for (const [name, method] of [
    ["金选.png", 0],
    ["T114.png", 8],
  ]) {
    const raw = Buffer.from("test"),
      body = method ? deflateRawSync(raw) : raw;
    const filename = Buffer.from(name),
      header = Buffer.alloc(30),
      entry = Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(0x800, 6);
    header.writeUInt16LE(method, 8);
    header.writeUInt32LE(body.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(filename.length, 26);
    entry.writeUInt32LE(0x02014b50);
    header.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(Buffer.concat(content).length, 42);
    content.push(header, filename, body);
    central.push(entry, filename);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(2, 8);
  end.writeUInt16LE(2, 10);
  end.writeUInt32LE(Buffer.concat(central).length, 12);
  end.writeUInt32LE(Buffer.concat(content).length, 16);
  return new File([...content, ...central, end], "icons.zip");
}
(async () => {
  const { chosen, conflicts } = await collect([
    archive(),
    new File(["x"], "妈刀.png"),
    new File(["y"], "C114.png"),
  ]);
  assert.deepEqual([...conflicts], ["c114"]);
  assert.deepEqual([...chosen.keys()], ["c414", "t114"]);
  for (const entry of chosen.values()) assert.equal(await (await entry.blob()).text(), "test");
  await assert.rejects(unpack(new Blob(["bad"])));
  console.log(
    "909 keys, separate item/trinket IDs, aliases, conflicts, stored and compressed ZIP entries passed",
  );
})();
