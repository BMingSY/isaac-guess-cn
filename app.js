(() => {
  "use strict";
  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const { search, byKey, label } = IsaacSearch,
    { choose, pool, columns, compare, day } = Game;
  const paths = {
    icons:
      "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M3 17l5-5 4 4 4-6 5 6M10 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
    calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 15l3 3 5-5",
    dice: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M7 7h.5M7 17h.5M12 12h.5M17 7h.5M17 17h.5",
    swords: "M3 3l4 1 12 12-3 3L4 7zM14 20l6-6M18 18l3 3M14 7l3-3 4-1-1 4-3 3M4 14l6 6M3 21l6-6",
    stats: "M4 20v-8h3v8H4zm7 0V4h3v16h-3zm7 0V9h3v11h-3z",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.01",
    search: "M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0M16 16l5 5",
    hint: "M9 17h6c0-4 4-4 4-9a7 7 0 0 0-14 0c0 5 4 5 4 9m0 3h6m-5 2h4",
    enter: "M20 5v10H4m6-6-6 6 6 6",
    flag: "M5 21V4c6-5 9 4 15 0v10c-6 4-9-5-15 0",
    shuffle: "M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3",
  };
  for (const i of $$("[data-i]"))
    i.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[i.dataset.i] + '"/></svg>';
  function esc(v) {
    return String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }
  const read = (k, backup, store) => {
    try {
      return JSON.parse((store || localStorage).getItem("cellar1:" + k)) ?? backup;
    } catch {
      return backup;
    }
  };
  const save = (k, v, store) => {
    try {
      (store || localStorage).setItem("cellar1:" + k, JSON.stringify(v));
    } catch {}
  };
  function solo(filter = "all", tries = 8, seconds = 0, seed, previous) {
    return {
      key: choose(filter, seed, previous),
      filter,
      tries,
      seconds,
      deadline: 0,
      guesses: [],
      hint: 0,
      end: "",
      date: day(),
    };
  }
  let daily = read("daily", null);
  if (!daily || daily.date !== day() || !byKey.has(daily.key)) daily = solo("all", 8, 0, day());
  let free = read("free", null);
  if (!free || !byKey.has(free.key)) free = solo();
  let session = read("session", null, sessionStorage),
    room = null,
    mode = session ? "room" : read("mode", "daily");
  if (!["daily", "free", "room"].includes(mode)) mode = "daily";
  let timer,
    confirmAction,
    busy = false,
    lastRoom = "",
    roomVersion = 0,
    showing = [],
    active = 0,
    ime = false;
  const state = () => (mode === "daily" ? daily : free);
  const $q = $("#q"),
    results = $("#results");
  function toast(s) {
    clearTimeout(timer);
    $("#notice").textContent = s;
    $("#notice").hidden = false;
    timer = setTimeout(() => ($("#notice").hidden = true), 2600);
  }
  function modal(s, ok) {
    confirmAction = ok;
    $("#modal").innerHTML = s;
    if (!$("dialog").open) $("dialog").showModal();
  }
  function confirm(title, body, ok, caption = "确定") {
    modal(
      "<h2>" +
        title +
        "</h2><p>" +
        body +
        '</p><div class="row-end"><button class="muted-btn" data-action="close">取消</button><button class="gold" data-action="ok">' +
        caption +
        "</button></div>",
      ok,
    );
  }
  function stats() {
    const a = read("stats", []),
      wins = a.filter((x) => x.win),
      duels = read("matches", []);
    modal(
      '<h2>我的战绩</h2><p>每日挑战与自由练习 · 本机</p><div class="stats"><span><b>' +
        a.length +
        "</b>已完成</span><span><b>" +
        wins.length +
        "</b>胜场</span><span><b>" +
        (a.length ? Math.round((100 * wins.length) / a.length) + "%" : "—") +
        "</b>胜率</span></div><p>双人对战　" +
        duels.filter((x) => x).length +
        " 胜 / " +
        duels.length +
        " 场</p><h3>最近对局</h3>" +
        (a
          .slice(-6)
          .reverse()
          .map(
            (x) =>
              "<p>" +
              esc(x.date) +
              "　" +
              (x.daily ? "每日" : "练习") +
              "　" +
              (x.win ? "✓ " + x.n + " 次" : "未猜中") +
              "　" +
              esc(byKey.get(x.key)?.zh) +
              "</p>",
          )
          .join("") || "<p>完成第一局后，这里会显示记录。</p>"),
    );
  }
  function help() {
    modal(
      "<h2>怎么玩</h2><p>先猜一件物品，每次提交后按颜色缩小范围。<b>绿色</b>完全匹配，<b>黄色</b>表示接近或部分相同，灰色表示不同。</p><p>↑ 表示答案更大或版本更晚，↓ 则相反。品质、版本、字数相差 1，编号相差 25 以内算接近。道具池和标签会比较整组内容。</p><p>题库按灰机 Wiki 忏悔+数据整理，含 " +
        Game.all.length +
        " 件可猜道具和 " +
        pool("trinket").length +
        " 件饰品。版本从重生起算。跟班按 Wiki 的跟班标签划分，标签栏只取常见主题，空集显示「无」。</p><p>试试「妈刀」「金选」「lhh」「D6」「C118」。方向键选择，回车提交。可用编号区分同名道具。</p><p>每天北京时间零点换题。自由练习可以筛选题库和限时。双人对战每轮 120 秒，先猜中的玩家得分，双方都没猜中则重赛。</p>",
    );
  }
  function heart(full) {
    return (
      '<svg viewBox="0 0 16 14" shape-rendering="crispEdges"><path fill="' +
      (full ? "#aa2d53" : "#4a405c") +
      '" d="M2 0h4v2h4V0h4v2h2v6h-2v2h-2v2h-2v2H6v-2H4v-2H2V8H0V2h2z"/><path fill="' +
      (full ? "#ff647e" : "#625975") +
      '" d="M2 0h4v2h4V0h4v2h2v4h-2v2h-2v2h-2v2H6v-2H4V8H2V6H0V2h2z"/><path fill="' +
      (full ? "#ffb9bd" : "#827698") +
      '" d="M2 2h3v2H2z"/></svg>'
    );
  }
  function answerHTML(key, title, action) {
    const x = byKey.get(key);
    return (
      "<div><small>" +
      esc(title) +
      "</small><br>" +
      ItemIcons.slot(x.key) +
      "<b>" +
      esc(label(x)) +
      '</b>　<a target="_blank" rel="noreferrer" href="https://isaac.huijiwiki.com/wiki/' +
      key.toUpperCase() +
      '">' +
      esc(x.en) +
      " · #" +
      x.id +
      " ↗</a><p>" +
      esc(x.quote) +
      '</p></div><div class="row-end">' +
      action +
      "</div>"
    );
  }
  function board(history, group, tries) {
    const heads = columns(group);
    $(".board").classList.toggle("trinket", group === "t");
    $("#head").innerHTML = heads.map((s) => "<div>" + s + "</div>").join("");
    $("#history").innerHTML = history
      .slice()
      .reverse()
      .map(
        (row) =>
          '<div class="row">' +
          row.cells
            .map(
              (cell, i) =>
                '<div data-head="' +
                heads[i] +
                '" class="' +
                cell.c +
                '" aria-label="' +
                heads[i] +
                " " +
                { no: "不匹配", yes: "匹配", near: "接近" }[cell.c] +
                " " +
                esc(cell.v) +
                '">' +
                (i === 0 ? ItemIcons.slot(row.key) : "") +
                esc(cell.v) +
                "</div>",
            )
            .join("") +
          "</div>",
      )
      .join("");
    $("#empty").hidden = history.length > 0;
    $("#n").textContent = history.length + " / " + tries;
    $("#hearts").innerHTML = Array.from({ length: tries }, (_, i) =>
      heart(i < tries - history.length),
    ).join("");
    $("#left").textContent = "剩余 " + (tries - history.length) + " 次机会";
  }
  function render() {
    const multi = mode === "room",
      practice = mode === "free",
      s = state();
    for (const el of $$("[data-mode]")) {
      el.classList.toggle("selected", mode === el.dataset.mode);
      el.setAttribute("aria-pressed", mode === el.dataset.mode);
    }
    $("#date").textContent = multi
      ? "双人对战  /  120s"
      : practice
        ? "自由练习  /  " + pool(s.filter).length + " 件物品"
        : "每日挑战  /  " + daily.date.replaceAll("-", ".");
    $("#headline").textContent = multi
      ? room?.id
        ? "房间 " + room.id
        : "好友对决"
      : practice
        ? s.filter === "trinket"
          ? "猜一件饰品"
          : "猜一件道具"
        : "猜猜今天的道具";
    const lobby = multi && (!room || ["waiting", "closed"].includes(room.phase));
    $("#setup").hidden = !lobby;
    $(".health").hidden = lobby;
    $("#tools").hidden = lobby;
    $("#duel").hidden = !multi || lobby;
    if (lobby) {
      lobbyView();
      return;
    }
    $("#filters").hidden = !practice;
    if (practice)
      for (const [sel, v] of [
        ["filter", s.filter],
        ["attempts", s.tries],
        ["seconds", s.seconds],
      ])
        $("#" + sel).value = v;
    let end,
      history,
      trinket = false;
    if (multi) {
      end = room.phase === "ended" || room.pass;
      history = room.history;
      $("#duel").innerHTML =
        "<span>BO" +
        room.bo +
        "　·　第 " +
        room.no +
        " 轮</span><b>我方 " +
        room.score[0] +
        " ∶ " +
        room.score[1] +
        " 对方</b><span>对手已猜 " +
        room.opponent +
        " 次" +
        (room.otherPass ? "（已结束）" : "") +
        '</span><span class="clock"></span><button class="muted-btn" data-action="leave">退出房间</button>';
      if (room.phase === "ended") {
        const result = room.over
          ? room.score[0] > room.score[1]
            ? "赢得比赛！"
            : "本场落败"
          : room.result;
        $("#finish").innerHTML = answerHTML(
          room.answer,
          result,
          room.over
            ? '<button class="gold" data-action="leave">返回大厅</button>'
            : '<button class="gold" data-action="next" ' +
                (room.ready ? "disabled" : "") +
                ">" +
                (room.ready ? "等待对手" : "准备下一轮") +
                "</button>",
        );
      } else if (room.pass) $("#finish").textContent = "本轮机会已用完或已放弃，等待对手完成。";
      board(history, "c", 8);
    } else {
      end = s.end;
      trinket = s.filter === "trinket";
      history = s.guesses.map((key) => ({ key, cells: compare(key, s.key) }));
      board(history, trinket ? "t" : "c", s.tries);
      if (end)
        $("#finish").innerHTML = answerHTML(
          s.key,
          s.end === "win"
            ? "猜中了！共 " + s.guesses.length + " 次"
            : s.end === "time"
              ? "时间到，答案是"
              : "本局答案",
          '<button class="muted-btn" data-action="copy">复制战绩</button><button class="gold" data-action="' +
            (practice ? "new" : "practice") +
            '">' +
            (practice ? "再来一局" : "去自由练习") +
            "</button>",
        );
      if (s.hint) {
        const x = byKey.get(s.key);
        $("#clue").textContent =
          "提示　" +
          (trinket ? "加入版本为" + x.ver : x.kind + "道具 · 品质 " + x.quality) +
          (s.hint > 1 ? "　/　拾取提示「" + x.quote + "」" : "");
      }
    }
    $("#clue").hidden = multi || !!end || !s.hint;
    $('[data-action="hint"]').hidden = multi;
    $('[data-action="hint"]').disabled = s.hint >= 2;
    $("#finish").hidden = !end;
    $("#support").hidden = $("#form").hidden = !!end;
    $q.placeholder = trinket ? "输入饰品名、别称、拼音或编号…" : "输入道具名、别称、拼音或编号…";
    const examples = trinket
      ? ["口水币", "回形针", "T12"]
      : practice && s.filter === "active"
        ? ["D6", "圣经", "R键"]
        : practice && s.filter === "four"
          ? ["妈刀", "圣心", "D6"]
          : ["妈刀", "金选", "D6"];
    $("#example").innerHTML =
      "试试" + examples.map((t) => '<button data-example="' + t + '">' + t + "</button>").join("");
    if (end) $("#left").textContent = multi ? "本轮已完成" : s.end === "win" ? "挑战成功" : "挑战结束";
    ItemIcons.refresh();
    tick();
  }
  function persist() {
    if (mode !== "room") save(mode, state());
  }
  function finish(reason) {
    const s = state();
    if (s.end) return;
    s.end = reason;
    const records = read("stats", []);
    if (!records.some((x) => mode === "daily" && x.daily && x.date === s.date))
      save(
        "stats",
        [
          ...records,
          {
            date: day(),
            daily: mode === "daily",
            key: s.key,
            n: s.guesses.length,
            win: reason === "win",
          },
        ].slice(-500),
      );
    persist();
    resetInput();
    render();
  }
  function tick() {
    let ms;
    if (mode === "room" && room?.phase === "playing") ms = room.until - Date.now();
    if (mode === "free" && !free.end && free.seconds) {
      ms = free.deadline ? free.deadline - Date.now() : free.seconds * 1000;
      if (ms <= 0) {
        finish("time");
        return;
      }
    }
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    for (const el of $$(".clock"))
      el.textContent =
        ms === undefined ? "" : Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }
  setInterval(() => {
    if (day() !== daily.date) {
      daily = solo("all", 8, 0, day());
      save("daily", daily);
      if (mode === "daily") {
        resetInput();
        render();
        toast("今日新题已更新");
      }
    }
    tick();
  }, 500);
  function dismiss() {
    results.hidden = true;
    $q.setAttribute("aria-expanded", "false");
    $q.removeAttribute("aria-activedescendant");
    showing = [];
    active = 0;
  }
  function resetInput() {
    dismiss();
    $q.value = "";
    $("#clear").hidden = true;
  }
  function select() {
    [...results.querySelectorAll("button")].forEach((b, i) =>
      b.setAttribute("aria-selected", i === active),
    );
    if (showing.length) $q.setAttribute("aria-activedescendant", "item-" + active);
  }
  function suggest() {
    const raw = $q.value.trim();
    $("#clear").hidden = !raw;
    if (!raw) {
      dismiss();
      return;
    }
    const filter = mode === "room" ? "all" : state().filter;
    const allowed = new Set(pool(filter));
    showing = search(raw, filter === "trinket" ? "t" : "c", 909)
      .filter((x) => allowed.has(x))
      .slice(0, 40);
    active = 0;
    results.innerHTML = showing.length
      ? showing
          .map((x, i) => {
            const a = x.alt.find((s) => s.toLowerCase().includes(raw.toLowerCase()));
            return (
              '<button type="button" id="item-' +
              i +
              '" data-index="' +
              i +
              '" role="option">' +
              ItemIcons.slot(x.key) +
              "<strong>" +
              x.key.toUpperCase() +
              "</strong>" +
              esc(label(x)) +
              (a ? "<small>" + esc(a) + "</small>" : "") +
              "<em>" +
              esc(x.en) +
              "</em></button>"
            );
          })
          .join("")
      : "<p>当前题库没有匹配项，试试其他名字或编号。</p>";
    results.hidden = false;
    ItemIcons.refresh();
    results.scrollTop = 0;
    $q.setAttribute("aria-expanded", "true");
    select();
  }
  async function guess(x) {
    if (busy || !x || $("#form").hidden) return;
    if (mode === "room") {
      await request("guess", { guess: x.key });
      resetInput();
    } else {
      const s = state();
      if (s.end) return;
      if (s.guesses.includes(x.key)) {
        toast("这件物品已经猜过了");
        return;
      }
      if (s.seconds && !s.deadline) s.deadline = Date.now() + s.seconds * 1000;
      if (s.deadline && s.deadline <= Date.now()) {
        finish("time");
        return;
      }
      s.guesses.push(x.key);
      if (x.key === s.key) {
        finish("win");
        return;
      }
      if (s.guesses.length >= s.tries) {
        finish("lose");
        return;
      }
      persist();
      resetInput();
      render();
    }
    if (!$("#form").hidden) $q.focus({ preventScroll: true });
  }
  $q.addEventListener("compositionstart", () => (ime = true));
  $q.addEventListener("compositionend", () => {
    ime = false;
    suggest();
  });
  $q.oninput = (e) => {
    if (!ime && !e.isComposing) suggest();
  };
  $q.onfocus = () => {
    if ($q.value) suggest();
  };
  $q.onkeydown = (e) => {
    if (ime || e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") {
      dismiss();
      return;
    }
    if (["ArrowDown", "ArrowUp"].includes(e.key) && showing.length) {
      e.preventDefault();
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + showing.length) % showing.length;
      select();
      $("#item-" + active).scrollIntoView({ block: "nearest" });
    }
  };
  $("#clear").onclick = () => {
    resetInput();
    $q.focus();
  };
  $("#form").onsubmit = (e) => {
    e.preventDefault();
    if (ime) return;
    if (!showing.length) suggest();
    if (showing[active]) guess(showing[active]);
    else {
      $q.focus();
      toast("请先选一件题库中的物品");
    }
  };
  results.onclick = (e) => {
    const b = e.target.closest("button");
    if (b) guess(showing[Number(b.dataset.index)]);
  };
  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest("form")) dismiss();
  });
  function newFree() {
    free = solo($("#filter").value, +$("#attempts").value, +$("#seconds").value, null, free.key);
    resetInput();
    persist();
    render();
  }
  function changeMode(next) {
    if (next === mode) return;
    if (mode === "room" && session) {
      confirm("退出当前房间？", "双方的对局都会结束。", async () => {
        await leave();
        changeMode(next);
      });
      return;
    }
    mode = next;
    resetInput();
    save("mode", mode);
    render();
  }
  for (const sel of $$("#filters select"))
    sel.onchange = () => {
      if (free.guesses.length && !free.end) {
        confirm("重新开始练习？", "更改条件会结束当前练习。", newFree);
        $("dialog").addEventListener("close", render, { once: true });
      } else newFree();
    };
  function lobbyView() {
    const box = $("#setup");
    if (room?.phase === "waiting") {
      box.innerHTML =
        "<div><h2>房间码　" +
        room.id +
        '</h2><p>等待另一位玩家加入。可用另一个浏览器或无痕窗口加入，或在局域网模式下邀请好友。</p></div><div><button class="gold" data-action="share">复制房间码</button> <button data-action="leave">关闭房间</button></div>';
    } else if (room?.phase === "closed")
      box.innerHTML =
        '<div><h2>对方已离开</h2><button class="muted-btn" data-action="leave">返回大厅</button></div>';
    else if (location.protocol === "file:")
      box.innerHTML =
        '<div><h2>开启双人模式</h2><p>在项目目录双击 play.cmd，或运行 node server.cjs，然后从本机地址进入。单人模式可以离线游玩。</p></div><div><button class="gold" data-mode="free">先练一局</button></div>';
    else
      box.innerHTML =
        '<div><h2>创建房间</h2><p>每轮 8 次机会，先猜中的一方得分。</p><button class="gold" data-action="create">创建房间</button><select aria-label="赛制" id="bo"><option value="1">BO1</option><option value="3" selected>BO3</option><option value="5">BO5</option><option value="7">BO7</option></select></div><div><h2>加入房间</h2><p>连接同一台服务器，输入好友的房间码。</p><input id="joinCode" placeholder="六位房间码" aria-label="房间码" maxlength="6"><button class="gold" data-action="join">加入</button></div>';
  }
  let pollBusy = false;
  async function post(v) {
    const res = await fetch("/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(v),
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json();
    if (data.error) throw Error(data.error);
    return data;
  }
  function clearRoom() {
    roomVersion++;
    session = null;
    room = null;
    lastRoom = "";
    save("session", null, sessionStorage);
  }
  async function request(op, extra = {}) {
    const poll = op === "state";
    if (busy || (poll && pollBusy)) return;
    if (poll) pollBusy = true;
    else busy = true;
    const version = ++roomVersion;
    try {
      let data = await post({ ...session, no: room?.no, op, ...extra });
      if (version !== roomVersion) return;
      if (op === "create" || op === "join") {
        session = data;
        save("session", session, sessionStorage);
        mode = "room";
        save("mode", mode);
        data = await post({ ...session, op: "state" });
        if (version !== roomVersion) return;
      }
      const stamp = JSON.stringify({ ...data, remaining: null });
      const changed = stamp !== lastRoom;
      if (data.no !== room?.no || room?.phase !== data.phase) resetInput();
      if (data.over && !room?.over && !session.scored) {
        session.scored = true;
        save("session", session, sessionStorage);
        save("matches", [...read("matches", []), data.score[0] > data.score[1]].slice(-500));
      }
      room = { ...data, until: Date.now() + data.remaining };
      lastRoom = stamp;
      if (changed) render();
    } catch (e) {
      if (version !== roomVersion) return;
      if (/不存在|无效|已过期/.test(e.message) && session) {
        clearRoom();
        render();
      }
      toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : "暂时无法连接对战服务器，请检查本地服务");
    } finally {
      if (poll) pollBusy = false;
      else busy = false;
    }
  }
  async function leave() {
    const prev = session;
    clearRoom();
    resetInput();
    render();
    if (prev) await post({ ...prev, op: "leave" }).catch(() => {});
  }
  setInterval(() => {
    if (mode === "room" && session && room?.phase !== "closed" && !room?.over) request("state");
  }, 900);
  async function copy(s) {
    try {
      await navigator.clipboard.writeText(s);
      toast("已复制");
    } catch {
      modal("<h2>复制内容</h2><pre>" + esc(s) + "</pre>");
    }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.mode) {
      changeMode(b.dataset.mode);
      return;
    }
    if (b.dataset.example) {
      $q.value = b.dataset.example;
      $q.focus();
      suggest();
      return;
    }
    const s = state();
    switch (b.dataset.action) {
      case "icons":
        ItemIcons.open(modal);
        break;
      case "stats":
        stats();
        break;
      case "help":
        help();
        break;
      case "new":
        if (free.guesses.length && !free.end) confirm("换一题？", "这局练习的进度将清空。", newFree);
        else newFree();
        break;
      case "hint":
        if (s.hint < 2) {
          s.hint++;
          persist();
          render();
        }
        break;
      case "giveup":
        confirm(
          "放弃本轮？",
          mode === "room" ? "对方仍可继续作答。" : "将揭晓答案，本局记为未猜中。",
          () => (mode === "room" ? request("pass") : finish("lost")),
          "放弃本轮",
        );
        break;
      case "practice":
        changeMode("free");
        if (free.end) newFree();
        break;
      case "copy":
        copy(
          "地窖寻物 · " +
            (mode === "free" ? "自由练习" : s.date) +
            " " +
            (s.end === "win" ? s.guesses.length : "X") +
            "/" +
            s.tries +
            " 提示 " +
            s.hint +
            "\n" +
            s.guesses
              .map((k) =>
                compare(k, s.key)
                  .map((v) => ({ yes: "🟩", near: "🟨", no: "⬛" })[v.c])
                  .join(""),
              )
              .join("\n"),
        );
        break;
      case "ok":
        $("dialog").close();
        confirmAction?.();
        break;
      case "close":
        $("dialog").close();
        break;
      case "share":
        copy(room.id);
        break;
      case "create":
        request("create", { bo: +$("#bo").value });
        break;
      case "join":
        request("join", { id: $("#joinCode").value.trim().toUpperCase() });
        break;
      case "leave":
        if (room.phase === "playing") confirm("退出房间？", "双方的本局比赛都会结束。", leave);
        else leave();
        break;
      case "next":
        request("next");
        break;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.id === "joinCode" && e.key === "Enter") $('[data-action="join"]').click();
  });
  render();
  if (session) request("state");
})();
