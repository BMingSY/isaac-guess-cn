const assert = require("node:assert/strict");
const { once } = require("node:events");
const { request } = require("node:http");
const { test } = require("node:test");
const { makeServer } = require("./server.cjs");

async function start(t, publicOrigin = null) {
  const server = makeServer({ publicOrigin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port;
}

// Set Host separately so LAN and tunnel requests can both run on loopback.
async function createRoom(base, origin, headers = {}) {
  const req = request(base + "/room", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, ...headers },
  });
  const response = once(req, "response");
  req.end(JSON.stringify({ op: "create" }));
  const [res] = await response;
  let body = "";
  for await (const chunk of res) body += chunk;
  assert.equal(res.headers["cache-control"], "no-store");
  if (res.statusCode === 200) assert.match(JSON.parse(body).id, /^[A-Z0-9]{6}$/);
  return res.statusCode;
}

test("local and LAN requests use the HTTP host, including its port", async (t) => {
  const base = await start(t);
  const lan = { Host: "192.168.1.12:4178" };
  assert.equal(await createRoom(base, base), 200);
  assert.equal(await createRoom(base, "http://" + lan.Host, lan), 200);
  assert.equal(await createRoom(base, "http://192.168.1.12", lan), 403);
  const forwarded = { ...lan, "X-Forwarded-Proto": "https" };
  assert.equal(await createRoom(base, "https://" + lan.Host, forwarded), 403);
});

test("the public HTTPS origin is fixed even when the proxy rewrites Host", async (t) => {
  const base = await start(t, "https://Game.example.com:443/");
  const headers = { "X-Forwarded-Proto": "https", "X-Forwarded-Host": "other.example.com" };
  assert.equal(await createRoom(base, "https://game.example.com", headers), 200);
  for (const origin of [base, "null", "http://game.example.com", "https://other.example.com"])
    assert.equal(await createRoom(base, origin, headers), 403);
});

test("proxy redirects preserve paths and queries and only target the configured site", async (t) => {
  const origin = "https://game.example.com:8443";
  const base = await start(t, origin);
  const path = "/index.html?mode=room";
  const redirect = await fetch(base + path, {
    redirect: "manual",
    headers: { "X-Forwarded-Proto": "http", "X-Forwarded-Host": "other.example.com" },
  });
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get("location"), origin + path);
  const page = await fetch(base + path, { method: "HEAD", headers: { "X-Forwarded-Proto": "https" } });
  assert.equal(page.status, 200);
  assert.match(page.headers.get("cache-control"), /no-transform/);
  assert.equal(await page.text(), "");
  assert.equal((await fetch(base + "/server.cjs", { method: "HEAD" })).status, 404);
});

test("invalid public origins fail before listening", () => {
  for (const publicOrigin of [
    "game.example.com",
    "http://game.example.com",
    "https://game.example.com/subdir",
    "https://game.example.com?query",
    "https://game.example.com/#room",
    "https://user@game.example.com",
  ])
    assert.throws(() => makeServer({ publicOrigin }), /PUBLIC_ORIGIN/);
});
