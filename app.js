(() => {
  "use strict";
  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const { search, byKey, label } = IsaacSearch,
    { choose, pool, columns, compare, day } = Game;
  const paths = {
    home: "M1 11 12 1l11 10h-3v11h-6v-7h-4v7H4V11Z",
    book: "M4 2h16v16H6v2h14v2H5l-2-2V4Zm3 3v10h2V5Zm5 1v2h5V6Zm0 4v2h4v-2Z",
    stats: "M2 9h5v13H2zm8-7h5v20h-5zm8 11h5v9h-5z",
    help: "M9 1h6v1h3v2h2v2h2v3h1v6h-1v3h-2v2h-2v2h-3v1H9v-1H6v-2H4v-2H2v-3H1V9h1V6h2V4h2V2h3Zm0 4v1H7v4h3V8h4v2h-2v1h-2v4h4v-2h2v-2h1V7h-1V6h-2V5Zm1 12v3h4v-3Z",
    arrow: "M2 10h2V8h2V6h2V4h2V2h2v7h11v6H12v7h-2v-2H8v-2H6v-2H4v-2H2Z",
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
  let trinkets = read("trinket", null);
  if (free?.filter === "trinket") {
    // Move a practice round from the previous version to its own menu entry.
    if (!trinkets) {
      trinkets = free;
      save("trinket", trinkets);
    }
    free = null;
  }
  if (!free || !byKey.has(free.key)) free = solo();
  if (!trinkets || !byKey.has(trinkets.key)) trinkets = solo("trinket");
  const modes = {
    daily: { title: "每日挑战", item: "c105", buddy: "c8" },
    trinket: { title: "饰品练习", item: "t1", buddy: "c67" },
    free: { title: "自由练习", item: "c489", buddy: "c390" },
    room: { title: "双人对战", item: "c579", buddy: "c100" },
  };
  const order = Object.keys(modes);
  const online = location.protocol === "https:";
  const route = () => (order.includes(location.hash.slice(1)) ? location.hash.slice(1) : "menu");
  let session = read("session", null, sessionStorage),
    room = null,
    mode = session ? "room" : route();
  $("#choices").innerHTML = order
    .map(
      (k) =>
        '<button class="paper" data-mode="' +
        k +
        '">' +
        ItemIcons.slot(modes[k].item) +
        "<span>" +
        modes[k].title +
        "</span></button>",
    )
    .join("");
  let timer,
    confirmAction,
    busy = false,
    lastRoom = "",
    roomVersion = 0,
    showing = [],
    active = 0,
    ime = false;
  const state = () => (mode === "daily" ? daily : mode === "trinket" ? trinkets : free);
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
    const title = $("#modal h2");
    if (title) title.id = "dialog-title";
    $("dialog").scrollTop = 0;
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
              (x.daily ? "每日" : x.key.startsWith("t") ? "饰品" : "练习") +
              "　" +
              (x.win ? "✓ " + x.n + " 次" : "未猜中") +
              "　" +
              ItemIcons.slot(x.key) +
              esc(byKey.get(x.key)?.zh) +
              "</p>",
          )
          .join("") || "<p>完成第一局后，这里会显示记录。</p>"),
    );
  }
  function help() {
    modal(
      "<h2>怎么玩</h2><p>先猜一件物品，每次提交后按颜色缩小范围。<b>绿色</b>完全匹配，<b>橙色</b>表示接近或部分相同，红色表示不同。</p><p>↑ 表示答案更大或版本更晚，↓ 则相反。品质、版本、字数相差 1，编号相差 25 以内算接近。道具池和标签会比较整组内容。</p><p>题库按灰机 Wiki 忏悔+数据整理，含 " +
        Game.all.length +
        " 件可猜道具和 " +
        pool("trinket").length +
        " 件饰品。版本从重生起算。跟班按 Wiki 的跟班标签划分，标签栏只取常见主题，空集显示「无」。</p><p>试试「妈刀」「金选」「lhh」「D6」「C118」。方向键选择，回车提交。可用编号区分同名道具。</p><p>每天北京时间零点换题。自由练习可筛选道具，饰品练习单独计进度，两种练习都可限时。双人对战每轮 120 秒，先猜中的玩家得分，双方都没猜中则重赛。</p>",
    );
  }
  function catalog() {
    modal(
      '<h2>物品图鉴</h2><div class="finder"><select id="scope" aria-label="图鉴分类">' +
        '<option value="all">道具</option><option value="trinket">饰品</option></select>' +
        '<input type="search" id="lookup" placeholder="名称、别称、拼音或编号" aria-label="搜索图鉴"></div>' +
        '<div id="atlas"></div><div class="pager"><button id="earlier">上一页</button>' +
        '<span id="page" aria-live="polite"></span><button id="later">下一页</button></div>',
    );
    const field = $("#lookup"),
      scope = $("#scope");
    if (mode === "trinket") scope.value = "trinket";
    let page = 0;
    const size = 20;
    function show(offset) {
      const items = pool(scope.value);
      const allowed = new Set(items);
      const matches = field.value.trim()
        ? search(field.value, scope.value === "trinket" ? "t" : "c", 909).filter((x) => allowed.has(x))
        : items;
      const pages = Math.ceil(matches.length / size);
      page = offset ? Math.max(0, Math.min(pages - 1, page + offset)) : 0;
      $("#atlas").innerHTML =
        matches
          .slice(page * size, (page + 1) * size)
          .map(
            (x) =>
              '<a href="https://isaac.huijiwiki.com/wiki/' +
              x.key.toUpperCase() +
              '" target="_blank" rel="noreferrer" title="' +
              esc([label(x), x.en, ...x.alt].join(" · ")) +
              '">' +
              ItemIcons.slot(x.key) +
              "<span>" +
              esc(label(x)) +
              "</span><small>" +
              x.key.toUpperCase() +
              "</small></a>",
          )
          .join("") || "<p>没有找到匹配的物品</p>";
      $("#page").textContent = matches.length + " 件 · " + (pages ? page + 1 : 0) + " / " + pages;
      $("#earlier").disabled = !page;
      $("#later").disabled = page + 1 >= pages;
    }
    field.oninput = scope.onchange = () => show(0);
    $("#earlier").onclick = () => show(-1);
    $("#later").onclick = () => show(1);
    show(0);
  }
  function heart(full) {
    return (
      '<img class="' + (full ? "full" : "spent") + '" width="24" height="22" src="mark.svg" alt="">'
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
    $("#hearts").innerHTML = Array.from({ length: tries }, (_, i) =>
      heart(i < tries - history.length),
    ).join("");
    $("#left").textContent = "剩余 " + (tries - history.length) + " 次机会";
  }
  function render() {
    const menu = mode === "menu";
    $("#menu").hidden = !menu;
    $("#home").hidden = menu;
    $("#play").hidden = menu;
    if (menu) return;
    const multi = mode === "room",
      practice = mode === "free" || mode === "trinket",
      s = state();
    const info = modes[mode];
    $("#current").innerHTML =
      ItemIcons.slot(info.item) +
      "<span><b>" +
      info.title +
      "</b><small>" +
      (multi
        ? "每轮 120 秒"
        : practice
          ? pool(s.filter).length + " 件"
          : daily.date.replaceAll("-", ".")) +
      "</small></span>";
    $("#buddy").innerHTML = ItemIcons.slot(info.buddy);
    $("#headline").textContent = multi
      ? room?.id
        ? "房间 " + room.id
        : "好友对决"
      : mode === "trinket"
        ? "猜一件饰品"
        : practice
          ? "猜一件道具"
          : "猜猜今天的道具";
    $("#yesterday").hidden = mode !== "daily";
    if (mode === "daily") {
      const date = new Date(daily.date);
      date.setUTCDate(date.getUTCDate() - 1);
      const x = byKey.get(choose("all", date.toISOString().slice(0, 10)));
      $("#yesterday").innerHTML =
        "<h3>昨日道具</h3>" + ItemIcons.slot(x.key) + "<div>" + esc(label(x)) + "</div>";
    }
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
    $("#hints").textContent = 2 - s.hint + "/2";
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
        '</span><button class="muted-btn" data-action="leave">退出房间</button>';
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
    const candidates = new Set(pool(multi ? "all" : s.filter));
    $("#example").innerHTML = examples
      .map((t) => {
        const x = search(t, trinket ? "t" : "c").find((x) => candidates.has(x));
        return x ? '<button data-example="' + t + '">' + ItemIcons.slot(x.key) + t + "</button>" : "";
      })
      .join("");
    if (end) $("#left").textContent = multi ? "本轮已完成" : s.end === "win" ? "挑战成功" : "挑战结束";
    tick();
  }
  function persist() {
    if (mode !== "room" && mode !== "menu") save(mode, state());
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
    const s = state();
    if ((mode === "free" || mode === "trinket") && !s.end && s.seconds) {
      ms = s.deadline ? s.deadline - Date.now() : s.seconds * 1000;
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
              "<span>" +
              esc(label(x)) +
              (a ? "<small>（" + esc(a) + "）</small>" : "") +
              "<em>" +
              esc(x.en) +
              "</em></span></button>"
            );
          })
          .join("")
      : "<p>当前题库没有匹配项，试试其他名字或编号。</p>";
    results.hidden = false;
    results.scrollTop = 0;
    $q.setAttribute("aria-expanded", "true");
    select();
    // Keep the field and first matches in view on short screens.
    const rect = results.getBoundingClientRect();
    const viewport = window.visualViewport;
    const bottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
    if (rect.top + Math.min(rect.height, 180) > bottom - 8) $q.scrollIntoView({ block: "center" });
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
    const latest = $("#history .row");
    if (latest && latest.getBoundingClientRect().bottom > innerHeight) {
      latest.scrollIntoView({ block: "nearest" });
    }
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
    const round = solo(
      $("#filter").value,
      +$("#attempts").value,
      +$("#seconds").value,
      null,
      state().key,
    );
    if (mode === "trinket") trinkets = round;
    else free = round;
    resetInput();
    persist();
    render();
  }
  function changeMode(next, push = true) {
    if (next === mode) return;
    if (mode === "room" && session) {
      if (!push) history.pushState(null, "", "#room");
      confirm("退出当前房间？", "双方的对局都会结束。", async () => {
        await leave();
        changeMode(next);
      });
      return;
    }
    if (push) history.pushState(null, "", next === "menu" ? location.href.split("#")[0] : "#" + next);
    mode = next;
    resetInput();
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener("popstate", () => {
    if ($("dialog").open) $("dialog").close();
    changeMode(route(), false);
  });
  for (const sel of $$("#filters select"))
    sel.onchange = () => {
      const filter = $("#filter").value;
      const next = filter === "trinket" ? "trinket" : "free";
      if (next !== mode) {
        changeMode(next);
        if (next === "trinket" || filter === free.filter) return;
        $("#filter").value = filter;
      }
      const s = state();
      if (s.guesses.length && !s.end) {
        confirm("重新开始练习？", "更改条件会结束当前练习。", newFree);
        $("dialog").addEventListener("close", render, { once: true });
      } else newFree();
    };
  function lobbyView() {
    const box = $("#setup");
    if (room?.phase === "waiting") {
      const invite = online
        ? "把房间码发给好友。对方在本站打开「双人对战」，输入房间码即可加入。"
        : "用另一个浏览器或无痕窗口加入。局域网对战时，请把局域网地址和房间码一起发给好友。";
      box.innerHTML =
        "<div><h2>房间码　" +
        room.id +
        "</h2><p>" +
        invite +
        '</p></div><div><button class="gold" data-action="share">复制房间码</button> <button data-action="leave">关闭房间</button></div>';
    } else if (room?.phase === "closed")
      box.innerHTML =
        '<div><h2>对方已离开</h2><button class="muted-btn" data-action="leave">返回大厅</button></div>';
    else if (location.protocol === "file:")
      box.innerHTML =
        '<div><h2>开启双人模式</h2><p>在项目目录双击 play.cmd，或运行 node server.cjs，然后从本机地址进入。单人模式可以离线游玩。</p></div><div><button class="gold" data-mode="free">先练一局</button></div>';
    else
      box.innerHTML =
        '<div><h2>创建房间</h2><p>每轮 8 次机会，先猜中的一方得分。</p><button class="gold" data-action="create">创建房间</button><select aria-label="赛制" id="bo"><option value="1">BO1</option><option value="3" selected>BO3</option><option value="5">BO5</option><option value="7">BO7</option></select></div><div><h2>加入房间</h2><p>输入好友发来的六位房间码。</p><input id="joinCode" placeholder="六位房间码" aria-label="房间码" maxlength="6"><button class="gold" data-action="join">加入</button></div>';
  }
  let pollBusy = false;
  async function post(v) {
    const res = await fetch("/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(v),
      signal: AbortSignal.timeout(online ? 12000 : 5000),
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
      const message = online ? "暂时无法连接对战服务器，请稍后重试" : "请检查本地服务和网络连接";
      toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : message);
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
      case "catalog":
        catalog();
        break;
      case "prev":
      case "forward":
        changeMode(
          order[
            (order.indexOf(mode) + (b.dataset.action === "prev" ? -1 : 1) + order.length) % order.length
          ],
        );
        break;
      case "stats":
        stats();
        break;
      case "help":
        help();
        break;
      case "new":
        if (s.guesses.length && !s.end) confirm("换一题？", "这局练习的进度将清空。", newFree);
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
          "撒一把 · " +
            (mode === "daily" ? s.date : modes[mode].title) +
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
                  .map((v) => ({ yes: "🟩", near: "🟧", no: "🟥" })[v.c])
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
