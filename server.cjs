/* Two-player server for local play, LAN, or an HTTPS reverse proxy. */
const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const { randomBytes, randomInt } = require("node:crypto");
require("./catalog.js");
require("./search.js");
require("./engine.js");
const { all, compare, choose } = Game;
const rooms = new Map();
const allowed = new Set(all.map((x) => x.key));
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
const roundMs = 120000;
function round(r, now) {
  r.target = choose("all", null, r.target);
  r.no++;
  r.until = now + roundMs;
  r.history = [[], []];
  r.events = [];
  r.pass = [false, false];
  r.winner = null;
  r.ready = [false, false];
  r.phase = "playing";
}
function elapsed(r, now) {
  return Math.max(0, Math.min(roundMs, roundMs - (r.until - now)));
}
function finish(r, winner, now) {
  r.phase = "ended";
  r.winner = winner;
  if (winner !== null) r.score[winner]++;
  r.over = r.score.some((n) => n > r.bo / 2);
  r.replays.push({ no: r.no, answer: r.target, winner, duration: elapsed(r, now), events: r.events });
  // Draws can extend even a BO1 indefinitely.
  if (r.replays.length > 32) r.replays.shift();
}
function replaysFor(r, me) {
  return r.replays.map((round) => ({
    ...round,
    winner: round.winner === null ? null : Number(round.winner !== me),
    events: round.events.map((e) => ({ ...e, player: Number(e.player !== me) })),
  }));
}
function api(v) {
  const now = Date.now();
  for (const [id, r] of rooms)
    if (now - r.seen > 30 * 60000 || now - r.started > 6 * 3600000) rooms.delete(id);
  if (v.op === "create") {
    if (rooms.size >= 128) fail("房间数量已达上限");
    let id = code();
    while (rooms.has(id)) id = code();
    const key = token();
    rooms.set(id, {
      id,
      keys: [key],
      phase: "waiting",
      no: 0,
      score: [0, 0],
      replays: [],
      started: now,
      seen: now,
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
    round(r, now);
    return { id: r.id, key };
  }
  const me = r.keys.indexOf(v.key);
  if (me < 0) fail("房间身份无效");
  const other = 1 - me;
  r.seen = now;
  if (r.phase === "playing" && now >= r.until) finish(r, null, now);
  if (v.op === "leave") {
    // A player may return to the lobby before the opponent receives the final score.
    if (!r.over) r.phase = "closed";
    return { ok: true };
  }
  if (v.op === "next" && r.phase === "ended" && !r.over && v.no === r.no) {
    r.ready[me] = true;
    if (r.ready.every(Boolean)) round(r, now);
  }
  if (r.phase === "playing" && v.no === r.no) {
    if (v.op === "pass" && !r.pass[me]) {
      r.events.push({ player: me, key: null, at: elapsed(r, now) });
      r.pass[me] = true;
      if (r.pass[other]) finish(r, null, now);
    }
    if (v.op === "guess" && !r.pass[me]) {
      if (!allowed.has(v.guess)) fail("无效道具");
      const a = r.history[me];
      if (a.includes(v.guess)) fail("这件道具已经猜过了");
      a.push(v.guess);
      r.events.push({ player: me, key: v.guess, at: elapsed(r, now) });
      if (v.guess === r.target) finish(r, me, now);
      else if (a.length >= 8) {
        r.pass[me] = true;
        if (r.pass[other]) finish(r, null, now);
      }
    }
  }
  const state = { phase: r.phase, id: r.id, bo: r.bo, score: [r.score[me], r.score[other]], no: r.no };
  if (r.phase === "ended" || r.phase === "closed") state.replays = replaysFor(r, me);
  if (["waiting", "closed"].includes(r.phase)) return state;
  Object.assign(state, {
    history: r.history[me].map((k) => ({ key: k, cells: compare(k, r.target) })),
    opponent: r.history[other].length,
    opponentProgress: r.history[other].map((k) => compare(k, r.target).map((cell) => cell.c)),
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
