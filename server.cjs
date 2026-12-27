/* Two-player server for local play, LAN, or an HTTPS reverse proxy. */
const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const { randomBytes, randomInt } = require("node:crypto");
require("./catalog.js");
require("./search.js");
require("./engine.js");
const { compare, poolFor, normalizeRules, drawTarget } = Game;
const rooms = new Map();
const token = () => randomBytes(18).toString("hex");
const code = () =>
  Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[randomInt(31)]).join("");
const files = new Set([
  "index.html",
  "app.js",
  "engine.js",
  "icons.js",
  "search.js",
  "style.css",
  "catalog.js",
  "mark.svg",
  "dungeon.svg",
  "paper.svg",
  "pixel-sc.woff2",
  "pixel-latin.woff2",
  "Trinket_sprite.png",
  "Collectibles_sprite.png",
]);
const types = {
  js: "text/javascript",
  html: "text/html",
  css: "text/css",
  svg: "image/svg+xml",
  png: "image/png",
  woff2: "font/woff2",
};
function fail(reason) {
  throw Error(reason);
}
function round(r, now) {
  r.target = drawTarget(r.items, r.rules.mode, r.target);
  r.category = Game.categoryOf(r.target);
  r.no++;
  r.until = now + r.rules.seconds * 1000;
  r.history = [[], []];
  r.events = [];
  r.pass = [false, false];
  r.winner = null;
  r.ready = [false, false];
  r.phase = "playing";
}
function startMatch(r, now) {
  r.match++;
  r.no = 0;
  r.score = [0, 0];
  r.over = false;
  r.votes = [false, false];
  round(r, now);
}
function elapsed(r, now) {
  const roundMs = r.rules.seconds * 1000;
  // A backward wall-clock correction must not move later replay events before earlier ones.
  return Math.max(r.events.at(-1)?.at ?? 0, Math.min(roundMs, roundMs - (r.until - now)));
}
function finish(r, winner, now) {
  r.phase = "ended";
  r.winner = winner;
  if (winner !== null) r.score[winner]++;
  r.over = r.score.some((n) => n > r.bo / 2);
  r.replays.push({
    match: r.match,
    no: r.no,
    mode: r.category,
    version: Game.clueVersion,
    tries: r.rules.tries,
    hideIdClue: r.rules.hideIdClue,
    answer: r.target,
    winner,
    duration: elapsed(r, now),
    events: r.events,
  });
  // Keep finished rounds through rematches, bounded even with unlimited draws.
  if (r.replays.length > 32) r.replays.shift();
}
function replaysFor(r, me) {
  return r.replays.map((round) => ({
    ...round,
    winner: round.winner === null ? null : Number(round.winner !== me),
    events: round.events.map((e) => ({ ...e, player: Number(e.player !== me) })),
  }));
}
// Only aggregate active room seats. Solo players never need to send a heartbeat.
function gameStatus(now) {
  let online = 0,
    playing = 0;
  for (const room of rooms.values()) {
    if (room.left || room.phase === "closed" || now - room.started > 6 * 3600000) continue;
    const active = room.presence.filter((t) => t > 0 && now - t <= 30000).length;
    online += active;
    if (active && room.phase === "playing" && room.until > now) playing++;
  }
  return { online, rooms: playing };
}
function api(v) {
  const now = Date.now();
  for (const [id, r] of rooms)
    if (now - r.seen > 30 * 60000 || now - r.started > 6 * 3600000) rooms.delete(id);
  if (v.op === "create") {
    if (rooms.size >= 128) fail("房间数量已达上限");
    const rules = normalizeRules(v.rules);
    const items = poolFor(rules);
    let id = code();
    while (rooms.has(id)) id = code();
    const key = token();
    rooms.set(id, {
      id,
      keys: [key],
      phase: "waiting",
      rules,
      items,
      allowed: new Set(items.map((x) => x.key)),
      match: 0,
      no: 0,
      score: [0, 0],
      replays: [],
      started: now,
      seen: now,
      presence: [now, 0],
      bo: [1, 3, 5, 7].includes(v.bo) ? v.bo : 3,
    });
    return { id, key };
  }
  const r = rooms.get(v.id);
  if (!r) fail("房间不存在或已过期");
  if (v.op === "join") {
    if (r.phase !== "waiting") fail("房间已满或已关闭");
    const key = token();
    r.keys.push(key);
    r.presence[1] = r.seen = now;
    startMatch(r, now);
    return { id: r.id, key };
  }
  const me = r.keys.indexOf(v.key);
  if (me < 0) fail("房间身份无效");
  const other = 1 - me;
  r.seen = now;
  if (r.over) {
    // An abandoned tab cannot silently agree to a game minutes later.
    for (const i of [me, other]) if (now - r.presence[i] > 30000) r.votes[i] = false;
  }
  r.presence[me] = now;
  const offline = now - r.presence[other] > 30000;
  if (r.phase === "playing" && now >= r.until) finish(r, null, now);
  if (v.op === "leave") {
    // A player may return to the lobby before the opponent receives the final score.
    if (r.over) {
      r.left = true;
      r.votes = [false, false];
    } else r.phase = "closed";
    return { ok: true };
  }
  // Old clients omit the match number. Never replay an old guess or vote in a new match.
  const current = (v.match ?? 1) === r.match && v.no === r.no;
  if (v.op === "rematch" && r.over && !r.left && current && typeof v.wanted === "boolean") {
    r.votes[me] = v.wanted;
    if (!offline && r.votes.every(Boolean)) startMatch(r, now);
  }
  if (v.op === "next" && r.phase === "ended" && !r.over && current) {
    r.ready[me] = true;
    if (r.ready.every(Boolean)) round(r, now);
  }
  if (r.phase === "playing" && current) {
    if (v.op === "pass" && !r.pass[me]) {
      r.events.push({ player: me, key: null, at: elapsed(r, now) });
      r.pass[me] = true;
      if (r.pass[other]) finish(r, null, now);
    }
    if (v.op === "guess" && !r.pass[me]) {
      if (!r.allowed.has(v.guess) || v.guess[0] !== r.target[0]) fail("这件物品不在本轮题库内");
      const a = r.history[me];
      if (a.includes(v.guess)) fail("这件物品已经猜过了");
      a.push(v.guess);
      r.events.push({ player: me, key: v.guess, at: elapsed(r, now) });
      if (v.guess === r.target) finish(r, me, now);
      else if (a.length >= r.rules.tries) {
        r.pass[me] = true;
        if (r.pass[other]) finish(r, null, now);
      }
    }
  }
  const state = {
    phase: r.phase,
    id: r.id,
    bo: r.bo,
    rules: r.rules,
    match: r.match,
    score: [r.score[me], r.score[other]],
    no: r.no,
  };
  if (r.over)
    state.rematch = { voted: r.votes[me], otherVoted: r.votes[other], left: !!r.left, offline };
  const alreadySeen = v.op === "state" && current && v.haveReplay === true;
  if ((r.phase === "ended" && !alreadySeen) || r.phase === "closed") state.replays = replaysFor(r, me);
  if (["waiting", "closed"].includes(r.phase)) return state;
  const clues = (key) => compare(key, r.target, r.rules);
  Object.assign(state, {
    category: r.category,
    history: r.history[me].map((key) => ({ key, cells: clues(key) })),
    opponent: r.history[other].length,
    opponentProgress: r.history[other].map((key) => clues(key).map((cell) => cell.c)),
    remaining: Math.max(0, r.until - now),
    pass: r.pass[me],
    otherPass: r.pass[other],
  });
  if (r.phase === "ended")
    Object.assign(state, {
      answer: r.target,
      result: r.winner === null ? "平局" : r.winner === me ? "本轮获胜" : "对手猜中了",
      over: r.over,
      ready: r.ready[me],
    });
  return state;
}
function parsePublicOrigin(value) {
  if (!value) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url?.protocol !== "https:" || url.href !== url.origin + "/")
    throw Error("PUBLIC_ORIGIN 应为 HTTPS 站点地址，例如 https://game.example.com");
  return url.origin;
}
function makeServer({ publicOrigin = process.env.PUBLIC_ORIGIN } = {}) {
  // TLS ends at the proxy. Never derive the public origin from forwarded host headers.
  const origin = parsePublicOrigin(publicOrigin);
  return http.createServer(async (req, res) => {
    const headers = {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "Content-Security-Policy":
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    };
    const send = (status, mime, body) => {
      res.writeHead(status, {
        ...headers,
        "Content-Type": mime.startsWith("text/") ? mime + "; charset=utf-8" : mime,
      });
      res.end(body);
    };
    if (origin && req.headers["x-forwarded-proto"] === "http") {
      const target = req.url.startsWith("/") ? req.url : "/";
      res.writeHead(308, { ...headers, Location: origin + target });
      return res.end();
    }
    const file = req.url.split("?")[0].slice(1) || "index.html";
    if ((req.method === "GET" || req.method === "HEAD") && file === "game-status")
      return send(200, "application/json", JSON.stringify(gameStatus(Date.now())));
    if ((req.method === "GET" || req.method === "HEAD") && files.has(file)) {
      if (origin) {
        // Keep the HTML intact through the proxy so it matches the self-only CSP.
        if (file === "index.html")
          headers["Cache-Control"] = "public, no-transform, max-age=0, must-revalidate";
        if (/\.(png|woff2)$/.test(file)) headers["Cache-Control"] = "public, max-age=3600";
      }
      return fs.readFile(path.join(__dirname, file), (e, b) =>
        e ? send(404, "text/plain", "Missing file") : send(200, types[file.split(".").pop()], b),
      );
    }
    if (req.method !== "POST" || file !== "room") return send(404, "text/plain", "Not found");
    const expectedOrigin = origin || "http://" + req.headers.host;
    if (
      req.headers["content-type"] !== "application/json" ||
      (req.headers.origin !== undefined && req.headers.origin !== expectedOrigin)
    )
      return send(403, "text/plain", "Forbidden");
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 2048) fail("请求过长");
      }
      send(200, "application/json", JSON.stringify(api(JSON.parse(body))));
    } catch (e) {
      send(
        400,
        "application/json",
        JSON.stringify({ error: e instanceof SyntaxError ? "数据格式错误" : e.message }),
      );
    }
  });
}
if (require.main === module) {
  const lan = process.argv.includes("--lan");
  const port = Number(process.env.PORT || 4178);
  const server = makeServer();
  server.on("error", (e) => {
    console.error(e.code === "EADDRINUSE" ? "端口已使用，请打开已有页面或配置 PORT" : e.message);
    process.exitCode = 1;
  });
  server.listen(port, lan ? "0.0.0.0" : "127.0.0.1", () => {
    const address = process.env.PUBLIC_ORIGIN || "http://127.0.0.1:" + server.address().port;
    console.log("撒一把  " + address);
    if (process.env.PUBLIC_ORIGIN) return;
    if (lan)
      for (const net of Object.values(require("node:os").networkInterfaces()))
        for (const addr of net)
          if (addr.family === "IPv4" && !addr.internal)
            console.log("局域网  http://" + addr.address + ":" + server.address().port);
  });
}
module.exports = { makeServer };
