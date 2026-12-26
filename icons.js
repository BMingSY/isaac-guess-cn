/* Only show an image for a resolved catalog key. User packs stay in this browser. */
(() => {
  "use strict";
  const { byKey, norm, list } = IsaacSearch;
  const imageFile = /\.(?:png|webp|jpe?g)$/i;
  const names = new Map();
  const canonical = (s) => norm(s).replace(/[^a-z0-9\u3400-\u9fff]/g, "");
  for (const x of list) {
    for (const name of [x.zh, x.en, ...x.alt]) {
      const k = canonical(name);
      if (!k) continue;
      if (!names.has(k)) names.set(k, new Set());
      names.get(k).add(x.key);
    }
  }
  const category = (name) =>
    /^(t|trinkets?|饰品)$/i.test(name) ? "t" : /^(c|items?|collectibles?|道具)$/i.test(name) ? "c" : "";
  const known = (k) => (byKey.has(k) ? k : null);
  function resolve(path, bare = "") {
    if (!imageFile.test(path) || /(^|[\\/])(__MACOSX|[.][^\\/]*)([\\/]|$)/.test(path)) return null;
    const dirs = path.replaceAll("\\", "/").split("/");
    let name = dirs.pop().replace(imageFile, "").normalize("NFKC").trim();
    try {
      name = decodeURIComponent(name);
    } catch {}
    const prefix = name.match(
      /^(collectibles?(?![a-z])|trinkets?(?![a-z])|items?(?![a-z])|饰品|道具|[ct](?=[#\s._-]*\d))[#\s._-]*/i,
    );
    if (prefix) name = name.slice(prefix[0].length);
    const folder = dirs.reverse().map(category).find(Boolean);
    const kind = prefix ? category(prefix[1]) : folder;
    const id = name.match(/^#?(\d{1,4})(?:[._\s-]+(.*)|$)/);
    if (id && !kind && !bare) return null;
    const tail = (id ? id[2] || "" : name).replace(/[\s_-]+(?:icon|sprite)$/i, "");
    const hits = [...(names.get(canonical(tail)) || [])];
    if (id) {
      const key = known((kind || bare) + Number(id[1]));
      if (hits.length && !hits.includes(key)) return null;
      return key;
    }
    const filtered = hits.filter((k) => !kind || k[0] === kind);
    return filtered.length === 1 ? filtered[0] : null;
  }

  const MB = 1024 * 1024;
  // Read only matching image entries. Never unpack archives to the filesystem.
  async function unpack(file) {
    if (file.size > 128 * MB) throw Error("ZIP 超过 128 MB，请改用文件夹导入。");
    const data = new Uint8Array(await file.arrayBuffer());
    const v = new DataView(data.buffer);
    const u16 = (p) => v.getUint16(p, true),
      u32 = (p) => v.getUint32(p, true);
    let end = data.length - 22;
    while (end >= Math.max(0, data.length - 65557) && u32(end) !== 0x06054b50) end--;
    if (end < Math.max(0, data.length - 65557) || u16(end + 4) || u16(end + 6) || u16(end + 10) > 12000)
      throw Error("请使用普通 ZIP，或直接选择图片文件夹。");
    let pos = u32(end + 16);
    const entries = [];
    for (let n = u16(end + 10); n > 0; n--) {
      if (u32(pos) !== 0x02014b50) throw Error("ZIP 文件目录不完整。");
      const flags = u16(pos + 8),
        method = u16(pos + 10),
        packed = u32(pos + 20),
        size = u32(pos + 24);
      const len = u16(pos + 28),
        offset = u32(pos + 42);
      const bytes = data.subarray(pos + 46, pos + 46 + len);
      let name = new TextDecoder().decode(bytes);
      if (!(flags & 0x800) && name.includes("\ufffd")) name = new TextDecoder("gbk").decode(bytes);
      pos += 46 + len + u16(pos + 30) + u16(pos + 32);
      if (!imageFile.test(name)) continue;
      entries.push({
        name,
        size,
        async blob() {
          if (flags & 1 || ![0, 8].includes(method) || u32(offset) !== 0x04034b50)
            throw Error("ZIP 格式不支持");
          const start = offset + 30 + u16(offset + 26) + u16(offset + 28);
          if (start + packed > data.length || packed > 2 * MB) throw Error("图片数据大小异常");
          const part = new Blob([data.subarray(start, start + packed)]);
          if (!method) {
            if (part.size !== size) throw Error("图片大小不符");
            return part;
          }
          const reader = part.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
          const chunks = [];
          let length = 0;
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            length += value.length;
            if (length > size) {
              await reader.cancel();
              throw Error("图片数据过大");
            }
            chunks.push(value);
          }
          if (length !== size) throw Error("图片不完整");
          return new Blob(chunks);
        },
      });
    }
    return entries;
  }

  async function collect(files, bare) {
    const entries = [];
    for (const file of files) {
      const path = file.webkitRelativePath || file.name;
      if (!file.webkitRelativePath && /\.zip$/i.test(path)) entries.push(...(await unpack(file)));
      else if (imageFile.test(path))
        entries.push({ name: path, size: file.size, blob: async () => file });
    }
    const chosen = new Map(),
      conflicts = new Set(),
      skipped = [];
    for (const entry of entries) {
      const key = resolve(entry.name, bare);
      if (!key || entry.size > MB || !entry.size) {
        skipped.push(entry.name);
        continue;
      }
      if (chosen.has(key)) conflicts.add(key);
      else chosen.set(key, entry);
    }
    for (const k of conflicts) chosen.delete(k);
    return { chosen, conflicts, skipped };
  }

  // Sprite sample from the supplied C414 screenshot. No other item reuses it.
  const palette = ["#080000", "#cb9400", "#ffeba0", "#a56300", "#ffffff", "#ffd73b"];
  const sample = [
    "00000000000000000000",
    "00000000000000000000",
    "00112221111111111300",
    "00144442555242521300",
    "00244210000155551300",
    "00241000000001551300",
    "00240000000000151300",
    "00120003151300051300",
    "00153035555100051300",
    "00155155551000351300",
    "00125555100003551300",
    "00125555000035551300",
    "00145555003555551300",
    "00145555335555551300",
    "00145555005555521300",
    "00125555005555541300",
    "00152555555552251300",
    "00111111111111112300",
    "00333333333333333300",
    "00000000000000000000",
    "00000000000000000000",
  ];
  if (typeof document === "undefined") {
    module.exports = { resolve, collect, unpack, sample, palette };
    return;
  }
  const icons = new Map();
  const registered = new WeakMap();
  const targets = [...Game.all, ...Game.pool("trinket")];
  function paint(el) {
    const key = el.dataset.sprite,
      img = icons.get(key);
    if (registered.get(el) === img && registered.has(el)) return;
    registered.set(el, img);
    el.hidden = !img && key !== "c414";
    const ctx = el.getContext("2d");
    ctx.clearRect(0, 0, 32, 32);
    if (el.hidden) return;
    if (img) {
      ctx.imageSmoothingEnabled = false;
      const scale = 32 / Math.max(img.width, img.height);
      const w = Math.round(img.width * scale),
        h = Math.round(img.height * scale);
      ctx.drawImage(img, Math.floor((32 - w) / 2), Math.floor((32 - h) / 2), w, h);
    } else {
      sample.forEach((line, y) =>
        [...line].forEach((index, x) => {
          ctx.fillStyle = palette[index];
          ctx.fillRect(x + 6, y + 5, 1, 1);
        }),
      );
    }
  }
  const refresh = () => document.querySelectorAll("canvas[data-sprite]").forEach(paint);
  function slot(key) {
    if (!byKey.has(key)) return "";
    return (
      '<canvas class="item-sprite" width="32" height="32" data-sprite="' +
      key +
      '" aria-hidden="true" hidden></canvas>'
    );
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("cellar-item-images", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("images");
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
  }
  async function save(rows, clear = false) {
    const db = await openDB();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction("images", "readwrite"),
          store = tx.objectStore("images");
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
        if (clear) store.clear();
        else for (const [key, blob] of rows) store.put(blob, key);
      });
    } finally {
      db.close();
    }
  }
  async function decode(blob) {
    const bitmap = await createImageBitmap(blob);
    if (bitmap.width > 1024 || bitmap.height > 1024 || bitmap.width < 4 || bitmap.height < 4) {
      bitmap.close();
      throw Error("图片尺寸不适用");
    }
    return bitmap;
  }
  async function restore() {
    const db = await openDB();
    try {
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction("images"),
          cursor = tx.objectStore("images").openCursor(),
          list = [];
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (c) {
            if (byKey.has(c.key)) list.push([c.key, c.value]);
            c.continue();
          }
        };
        tx.oncomplete = () => resolve(list);
        tx.onabort = () => reject(tx.error);
      });
      for (const [k, b] of rows) {
        try {
          icons.set(k, await decode(b));
        } catch {}
      }
      refresh();
    } finally {
      db.close();
    }
  }
  const ready = restore().catch(() => {});
  function summary() {
    const missing = targets.filter((x) => !icons.has(x.key) && x.key !== "c414");
    return { missing, total: targets.length, loaded: targets.length - missing.length };
  }
  function open(modal) {
    modal(
      '<h2>物品图标</h2><p id="counts"></p>' +
        "<p>一次选择一整份 ZIP 或文件夹。图标仅保存在此浏览器，不会上传或发送给对手。</p>" +
        '<p class="icon-note">支持 C114.png、T1.png、collectibles_114_…、trinket_001_… 和可唯一识别的物品名。</p>' +
        '<label class="numeric-type">纯数字文件名<select id="bare"><option value="">按上级目录区分</option><option value="c">道具</option><option value="t">饰品</option></select></label>' +
        '<div class="pack-actions"><button id="choose-files" class="gold">选择 ZIP 或图片</button><button id="choose-dir" class="muted-btn">选择文件夹</button></div>' +
        '<input type="file" accept=".zip,.png,.webp,.jpeg,.jpg" multiple id="icon-files" hidden>' +
        '<input type="file" webkitdirectory multiple id="icon-dir" hidden>' +
        '<p id="import-note" role="status"></p><details id="pack-issues" hidden><summary>检查跳过的文件</summary><pre></pre></details>' +
        '<details id="gaps"><summary>查看缺失的图标</summary><pre></pre></details>' +
        '<button id="reset-icons" hidden>清除本机导入的图标</button>',
    );
    const get = (s) => document.querySelector(s);
    const note = get("#import-note"),
      counts = get("#counts"),
      gaps = get("#gaps"),
      reset = get("#reset-icons");
    const issues = get("#pack-issues"),
      bare = get("#bare");
    const controls = [reset, get("#choose-files"), get("#choose-dir"), bare];
    const disable = (flag) => controls.forEach((el) => (el.disabled = flag));
    const update = () => {
      const { missing, total, loaded } = summary();
      counts.textContent = "已匹配 " + loaded + " / " + total + "　·　缺图时只显示名称与编号";
      gaps.hidden = !missing.length;
      gaps.querySelector("pre").textContent = missing
        .map((x) => x.key.toUpperCase() + "　" + IsaacSearch.label(x))
        .join("\n");
      reset.hidden = !icons.size;
    };
    disable(true);
    ready.then(() => {
      update();
      disable(false);
    });
    for (const type of ["files", "dir"]) {
      const input = get("#icon-" + type);
      get("#choose-" + type).onclick = () => input.click();
      input.onchange = async () => {
        if (!input.files.length) return;
        disable(true);
        issues.hidden = true;
        reset.textContent = "清除本机导入的图标";
        note.textContent = "正在检查图片…";
        try {
          const { chosen, conflicts, skipped } = await collect(input.files, bare.value);
          const pictures = new Map(),
            blobs = new Map();
          let total = 0,
            area = 0;
          for (const [key, entry] of chosen) {
            if (total + entry.size > 64 * MB) {
              skipped.push(entry.name);
              continue;
            }
            try {
              const blob = await entry.blob(),
                img = await decode(blob);
              if (area + img.width * img.height > 24 * MB) {
                img.close();
                skipped.push(entry.name);
                continue;
              }
              total += blob.size;
              area += img.width * img.height;
              blobs.set(key, blob);
              pictures.set(key, img);
            } catch {
              skipped.push(entry.name);
            }
          }
          let persistent = true;
          if (blobs.size)
            try {
              await save(blobs);
            } catch {
              persistent = false;
            }
          for (const [k, img] of pictures) {
            icons.get(k)?.close();
            icons.set(k, img);
          }
          note.textContent =
            "已导入 " +
            pictures.size +
            " 张，跳过 " +
            skipped.length +
            " 个文件，" +
            conflicts.size +
            " 个编号冲突。" +
            (persistent ? "" : "浏览器无法保存，刷新后需重新导入。");
          issues.hidden = !conflicts.size && !skipped.length;
          issues.querySelector("pre").textContent = [
            ...[...conflicts].map((k) => "重复编号 " + k.toUpperCase()),
            ...skipped,
          ].join("\n");
          refresh();
          update();
        } catch (e) {
          note.textContent = "导入失败。" + e.message;
        } finally {
          input.value = "";
          disable(false);
        }
      };
    }
    reset.onclick = async () => {
      if (reset.textContent !== "再次点击确认清除") {
        reset.textContent = "再次点击确认清除";
        return;
      }
      disable(true);
      try {
        await save([], true);
        icons.forEach((img) => img.close());
        icons.clear();
        note.textContent = "已清除导入的图片，游戏进度保持不变。";
        issues.hidden = true;
        refresh();
        update();
      } catch {
        note.textContent = "清除失败，请检查浏览器存储设置。";
      } finally {
        disable(false);
      }
    };
  }
  globalThis.ItemIcons = { slot, refresh, open };
})();
