(() => {
  "use strict";
  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const { search, byKey, label } = IsaacSearch,
    {
      choose,
      pool,
      columns,
      compare,
      day,
      poolFor,
      normalizeRules,
      drawTarget,
      categoryOf,
      poolModes,
      itemFilters,
      sources,
    } = Game;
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
  const soloRules = (rules) => normalizeRules(rules, { practice: true });
  let hideSoloId = read("hideSoloId", false) === true;
  function solo(rules, previous, seed) {
    const key = seed ? choose("all", seed) : drawTarget(poolFor(rules), rules.mode, previous);
    return {
      key,
      category: categoryOf(key),
      rules,
      deadline: 0,
      guesses: [],
      hint: 0,
      end: "",
      date: day(),
    };
  }
  function restore(saved, kind) {
    const seed = kind === "daily" ? day() : null;
    const defaults = soloRules({
      mode: kind === "trinket" ? "trinket" : "item",
      hideIdClue: hideSoloId,
    });
    if (
      byKey.has(saved?.key) &&
      (!seed || (saved.date === seed && saved.key === choose("all", seed)))
    ) {
      // Older practice saves kept the filter and limits on the round itself.
      try {
        const rules = seed
          ? defaults
          : soloRules({
              ...(saved.rules || {
                mode: defaults.mode,
                filter: kind === "trinket" ? "all" : saved.filter,
                tries: saved.tries,
                seconds: saved.seconds,
              }),
              hideIdClue: hideSoloId,
            });
        const category = categoryOf(saved.key);
        const candidates = new Set(poolFor(rules, category).map((x) => x.key));
        if (candidates.has(saved.key) && saved.guesses.every((key) => candidates.has(key)))
          return { ...saved, category, rules };
      } catch {
        // Discard only an invalid save, keeping the other modes intact.
      }
    }
    return solo(defaults, null, seed);
  }
  let savedFree = read("free", null),
    savedTrinket = read("trinket", null);
  if (savedFree?.filter === "trinket") {
    if (!savedTrinket) {
      savedTrinket = savedFree;
      save("trinket", savedTrinket);
    }
    savedFree = null;
  }
  const solos = {
    daily: restore(read("daily", null), "daily"),
    free: restore(savedFree, "free"),
    trinket: restore(savedTrinket, "trinket"),
  };
  function setSoloIdHidden(hidden) {
    hideSoloId = hidden;
    save("hideSoloId", hidden);
    for (const round of Object.values(solos)) round.rules.hideIdClue = hidden;
  }
  const modes = {
    daily: { title: "每日挑战", item: "c105", buddy: "c8" },
    trinket: { title: "饰品练习", item: "t1", buddy: "c67" },
    free: { title: "自由练习", item: "c489", buddy: "c390" },
    room: { title: "双人对战", item: "c579", buddy: "c100" },
  };
  const order = Object.keys(modes);
  const online = location.protocol === "https:";
  $("#arcade").hidden = location.origin !== "https://isaac-guess.lzh-qwq.top";
  const hasInvite = () => location.hash.startsWith("#room/");
  const roomCode = (s) =>
    s
      .trim()
      .match(/(?:^|#room\/)([A-Z0-9]{6})$/i)?.[1]
      .toUpperCase();
  const route = () => {
    if (hasInvite()) return "room";
    const name = location.hash.slice(1);
    return order.includes(name) ? name : "menu";
  };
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
  const state = () => solos[mode];
  const activeRound = () => (mode === "room" ? room : state());
  const $q = $("#q"),
    results = $("#results");
  function toast(s) {
    clearTimeout(timer);
    $("#notice").textContent = s;
    $("#notice").hidden = false;
    timer = setTimeout(() => ($("#notice").hidden = true), 2600);
  }
  function modal(s, ok) {
    stopReplay();
    confirmAction = ok;
    if (typeof s === "string") $("#modal").innerHTML = s;
    else $("#modal").replaceChildren(s);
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
      '<h2>我的战绩</h2><p>每日挑战与练习 · 本机</p><div class="stats"><span><b>' +
        a.length +
        "</b>已完成</span><span><b>" +
        wins.length +
        "</b>胜场</span><span><b>" +
        (a.length ? Math.round((100 * wins.length) / a.length) + "%" : "—") +
        "</b>胜率</span></div>" +
        (read("soloReplay", null)
          ? '<button class="muted-btn recent" data-action="recentSolo">回放最近单人局</button>'
          : "") +
        "<p>双人对战　" +
        duels.filter((x) => x).length +
        " 胜 / " +
        duels.length +
        " 场</p>" +
        recentReplay() +
        "<h3>最近对局</h3>" +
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
    modal(`<h2>怎么玩</h2>
      <p>先猜一件物品，看线索缩小范围。<b>绿色</b>表示完全相同，<b>橙色</b>表示接近或部分相同，红色表示不同。↑ 表示答案更大或版本更晚，↓ 则相反。</p>
      <p>道具和饰品都比较效果，饰品还比较触发条件。效果、触发条件、道具池和标签按整组比较，有重合就会提示。每次猜测下方会显示效果说明。</p>
      <p>中文名长度按图鉴里的中文名计算。比如搜「妈刀」猜「妈妈的菜刀」算 5 个字，同名道具的区分标记不计入。品质、版本、长度相差 1，编号相差 25 以内算接近。</p>
      <p>可搜名字、拼音、效果或编号。试试「妈刀」「金选」「lhh」「D6」「C118」或「受伤 硬币」。多个关键词用空格分隔，方向键选择，回车提交。隐藏编号线索后，仍可按编号搜索。</p>
      <h3>每日与练习</h3>
      <p>每日挑战所有人同题，北京时间零点换题。练习里点「题库与规则」可选道具、饰品或混池，筛选道具池，设置机会和限时。计时从第一次猜测开始。每日和练习共用隐藏编号开关，切换不换题。结算后可逐步回放。</p>
      <p>练习和双人混池每轮开局公布类别，道具、饰品各占一半概率。道具筛选只影响道具题。</p>
      <h3>双人对战</h3>
      <p>房主选择规则，用邀请链接让好友加入。先猜中得分，平局重赛。右侧只显示对手的颜色格，结算后可回放。整场结束后双方都点「再来一局」即可原房间再战。</p>
      <p>题库按灰机 Wiki 忏悔+数据整理，含 ${Game.all.length} 件可猜道具和 ${pool("trinket").length} 件饰品。版本从重生起算。跟班按 Wiki 的跟班标签划分，标签栏只取常见主题，空集显示「无」。</p>`);
  }
  function catalog() {
    modal(
      '<h2>物品图鉴</h2><div class="finder"><select id="scope" aria-label="图鉴分类">' +
        '<option value="all">道具</option><option value="trinket">饰品</option></select>' +
        '<input type="search" id="lookup" placeholder="名称、效果、拼音或编号" aria-label="搜索图鉴"></div>' +
        '<div id="atlas"></div><div class="pager"><button id="earlier">上一页</button>' +
        '<span id="page" aria-live="polite"></span><button id="later">下一页</button></div>',
    );
    const field = $("#lookup"),
      scope = $("#scope");
    if ((activeRound()?.category || activeRound()?.rules.mode) === "trinket") scope.value = "trinket";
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
              esc([label(x), x.en, ...x.alt, x.effect].join(" · ")) +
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
      esc(x.effect) +
      '</p></div><div class="row-end">' +
      action +
      "</div>"
    );
  }
  const colorName = { no: "不匹配", yes: "匹配", near: "接近" };
  function voteButton({ voted, left, offline }) {
    if (left) return '<button class="gold" data-action="leave">返回大厅</button>';
    return `<button class="${voted ? "muted-btn" : "gold"}" data-action="rematch"
      aria-pressed="${voted}" ${offline && !voted ? "disabled" : ""}>${voted ? "取消再战" : "再来一局"}</button>`;
  }
  function voteStatus({ voted, otherVoted, left, offline }) {
    if (left) return '<div class="votes" role="status">对方已离开房间</div>';
    const message = offline
      ? "对方暂时离线"
      : voted
        ? "等待对手同意"
        : otherVoted
          ? "对手想再来一局"
          : "双方同意即可再战";
    return `<div class="votes"><span role="status">${Number(voted) + Number(otherVoted)} / 2 · ${message}</span>
      <button data-action="leave">返回大厅</button></div>`;
  }
  const headHTML = (heads) => heads.map((s) => "<div>" + s + "</div>").join("");
  function rowHTML(row, heads, showEffect) {
    const cells = row.cells.map(
      ({ c, v }, i) =>
        `<div data-head="${heads[i]}" class="${c}" aria-label="${heads[i]} ${colorName[c]} ${esc(v)}">` +
        (i === 0 ? ItemIcons.slot(row.key) : "") +
        esc(v) +
        "</div>",
    );
    const effect = showEffect ? `<p class="effect-text">${esc(byKey.get(row.key).effect)}</p>` : "";
    return `<div class="row">${cells.join("")}${effect}</div>`;
  }
  function styleBoard(el, group, rules) {
    const heads = columns(group || "item", rules);
    el.classList.toggle("trinket", group === "trinket");
    el.classList.toggle("classic", rules.version === 0);
    el.classList.toggle("with-length", heads.includes("中文名长度"));
    el.classList.toggle("no-id", !!rules.hideIdClue);
    el.dataset.columns = heads.length;
    return heads;
  }
  function board(history, group, rules) {
    const { tries } = rules;
    const heads = styleBoard($("#tools .board"), group, rules);
    $("#head").innerHTML = headHTML(heads);
    $("#history").innerHTML = history
      .slice()
      .reverse()
      .map((row) => rowHTML(row, heads, true))
      .join("");
    $("#hearts").innerHTML = Array.from({ length: tries }, (_, i) =>
      heart(i < tries - history.length),
    ).join("");
    $("#left").textContent = "剩余 " + (tries - history.length) + " 次机会";
  }
  const sides = ["我方", "对手"];
  const colorsOf = (cells) => cells.map((cell) => cell.c);
  function tracksHTML(tracks, passed, settings, current) {
    const { mode = "c", tries = 8 } = settings;
    const heads = columns(mode, settings);
    function move(row, i) {
      const name = !row ? "未猜" : row.key ? label(byKey.get(row.key)) : "已隐藏";
      const description = row ? row.colors.map((c, j) => heads[j] + colorName[c]).join("，") : "";
      const title = esc(`第 ${i + 1} 猜　${name}　${description}`);
      const cells = heads.map((_, j) => `<i class="${row?.colors[j] || "empty"}"></i>`).join("");
      const item = row?.key ? ItemIcons.slot(row.key) : row ? "?" : "";
      const content =
        `<span class="move-no">${i + 1}</span><span class="piece">${item}</span>` +
        `<span class="move-name">${row ? esc(name) : ""}</span><span class="chips">${cells}</span>`;
      if (row?.step)
        return `<button class="move" data-step="${row.step}" aria-current="${current === row.step}"
          title="${title}" aria-label="${title}">${content}</button>`;
      return `<div class="move" role="img" title="${title}" aria-label="${title}">${content}</div>`;
    }
    return (
      '<div class="tracks">' +
      tracks
        .map(
          (rows, player) =>
            `<section class="track"><div class="track-label"><b>${settings.solo ? "我的猜测" : sides[player]}</b>` +
            `<span>${passed[player] ? "已结束　" : ""}${rows.length} / ${tries}</span></div>` +
            Array.from({ length: tries }, (_, i) => move(rows[i], i)).join("") +
            "</section>",
        )
        .join("") +
      "</div>"
    );
  }
  function replayTracks(round, step = round.events.length) {
    const tracks = round.solo ? [[]] : [[], []];
    round.events.slice(0, step).forEach(({ player, key }, i) => {
      if (key)
        tracks[player].push({
          key,
          colors: colorsOf(compare(key, round.answer, round)),
          step: i + 1,
        });
    });
    return tracks;
  }
  function raceView() {
    const ended = room.phase === "ended";
    const tracks = ended
      ? replayTracks(room.replays.at(-1))
      : [
          room.history.map(({ key, cells }) => ({ key, colors: colorsOf(cells) })),
          room.opponentProgress.map((colors) => ({ colors })),
        ];
    const tip = !ended
      ? "对手猜测已隐藏，本轮结束后揭晓"
      : tracks.some((rows) => rows.length)
        ? "点击任意一猜，回看当时的线索"
        : "本轮双方都没有提交猜测";
    $("#race").innerHTML =
      tracksHTML(tracks, ended ? [] : [room.pass, room.otherPass], {
        ...room.rules,
        mode: room.category,
      }) + `<p class="race-tip">${tip}</p>`;
  }
  function soloReplay(s) {
    return {
      solo: true,
      version: Game.clueVersion,
      mode: s.category,
      tries: s.rules.tries,
      hideIdClue: s.rules.hideIdClue,
      answer: s.key,
      win: s.end === "win",
      events: s.guesses.map((key) => ({ player: 0, key })),
    };
  }
  function recentReplay() {
    return read("replay", []).length
      ? '<button class="muted-btn recent" data-action="recent">回放最近对战</button>'
      : "";
  }
  let replayTimer;
  function stopReplay() {
    clearInterval(replayTimer);
    replayTimer = null;
  }
  $("dialog").addEventListener("close", stopReplay);
  function replayEvent(round, step) {
    const event = round.events[step - 1];
    if (round.solo) return event ? `第 ${step} 猜　${label(byKey.get(event.key))}` : "本轮开始";
    const sec = Math.floor((event?.at ?? (round.events.length ? 0 : round.duration)) / 1000);
    const time = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
    const text = !round.events.length
      ? "本轮无人作答"
      : !event
        ? "本轮开始"
        : sides[event.player] + (event.key ? "猜了 " + label(byKey.get(event.key)) : "放弃了本轮");
    return time + "　" + text;
  }
  function replay(rounds, startAt) {
    if (!rounds?.length) return;
    const single = rounds[0].solo;
    const outcome = (r) =>
      r.solo ? (r.win ? "猜中" : "未猜中") : r.winner === null ? "平局" : sides[r.winner] + "获胜";
    const multiple = rounds.at(-1).match > 1;
    const options = single
      ? ""
      : rounds
          .map(
            (r, i) =>
              `<option value="${i}">${multiple ? esc(r.match) + "场 " : "第"}${esc(r.no)}轮 · ${r.winner === null ? "平" : r.winner === 0 ? "胜" : "负"}</option>`,
          )
          .join("");
    modal(`<section id="replay">
      <div class="replay-title"><h2>${single ? "单人回放" : "对局回放"}</h2>
        ${single ? "" : `<select id="rounds" aria-label="回放轮次">${options}</select>`}
      </div>
      <div class="transport">
        <button class="muted-btn" id="backStep">上一步</button>
        <button class="gold" id="playSteps">播放</button>
        <button class="muted-btn" id="nextStep">下一步</button>
        <input type="range" min="0" id="seek" aria-label="回放进度">
        <output id="position" for="seek"></output>
      </div>
      <div id="replayTracks"></div>
      <div id="eventText" role="status"></div>
      <div class="board" id="detail"></div>
      <div id="replayAnswer"></div>
    </section>`);
    const select = $("#rounds"),
      slider = $("#seek"),
      play = $("#playSteps");
    let round, step, total, heads;
    function seek(n, playing = false) {
      step = Math.max(0, Math.min(total, n));
      if (!playing || step === total) stopReplay();
      play.textContent = replayTimer ? "暂停" : step === total ? "重播" : "播放";
      play.disabled = !total;
      $("#backStep").disabled = step === 0;
      $("#nextStep").disabled = step === total;
      slider.value = step;
      slider.disabled = !total;
      $("#position").textContent = step + " / " + total;
      $("#replayTracks").innerHTML = tracksHTML(replayTracks(round, step), [], round, step);
      const e = round.events[step - 1];
      $("#eventText").textContent = replayEvent(round, step);
      $("#detail").innerHTML = e?.key
        ? '<div class="head">' +
          headHTML(heads) +
          "</div>" +
          rowHTML({ key: e.key, cells: compare(e.key, round.answer, round) }, heads, !!round.mode)
        : "";
    }
    function start() {
      stopReplay();
      replayTimer = setInterval(() => seek(step + 1, true), 1800);
      seek(step === total ? (total === 1 ? 0 : 1) : step, true);
    }
    function loadRound(at) {
      const saved = rounds[select?.selectedIndex ?? 0];
      round = { ...saved, version: saved.version ?? (saved.mode ? 1 : 0) };
      heads = styleBoard($("#detail"), round.mode, round);
      total = round.events.length;
      slider.max = total;
      $("#replayAnswer").innerHTML =
        "<span>本轮" +
        (poolModes[round.mode] || "") +
        "答案 " +
        ItemIcons.slot(round.answer) +
        esc(label(byKey.get(round.answer))) +
        "</span><b>" +
        outcome(round) +
        "</b>";
      seek(at ?? 1);
      if (at === undefined && total > 1) start();
    }
    $("#backStep").onclick = () => seek(step - 1);
    $("#nextStep").onclick = () => seek(step + 1);
    play.onclick = () => (replayTimer ? seek(step) : start());
    slider.oninput = () => seek(+slider.value);
    $("#replayTracks").onclick = (e) => {
      const button = e.target.closest("[data-step]");
      if (button) seek(+button.dataset.step);
    };
    if (select) {
      select.onchange = () => loadRound();
      select.selectedIndex = rounds.length - 1;
    }
    loadRound(startAt);
  }
  $("#race").onclick = (e) => {
    const button = e.target.closest("[data-step]");
    if (button) replay(room.replays, +button.dataset.step);
  };
  function render() {
    const menu = mode === "menu";
    $("#menu").hidden = !menu;
    $("#home").hidden = menu;
    $("#play").hidden = menu;
    const racing = mode === "room" && ["playing", "ended"].includes(room?.phase);
    document.body.classList.toggle("in-duel", racing);
    $("#race").hidden = !racing;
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
        ? room
          ? poolModes[room.rules.mode] + " · " + room.rules.seconds + " 秒"
          : "自选规则"
        : practice
          ? poolModes[s.rules.mode] + " · " + poolFor(s.rules, s.category).length + " 件"
          : s.date.replaceAll("-", ".")) +
      "</small></span>";
    $("#buddy").innerHTML = ItemIcons.slot(info.buddy);
    $("#headline").textContent = multi
      ? room?.id
        ? "房间 " + room.id
        : "好友对决"
      : practice
        ? (s.rules.mode === "mixed" ? "本轮" : "猜一件") + poolModes[s.category]
        : "猜猜今天的道具";
    $("#yesterday").hidden = mode !== "daily";
    if (mode === "daily") {
      const date = new Date(s.date);
      date.setUTCDate(date.getUTCDate() - 1);
      const x = byKey.get(choose("all", date.toISOString().slice(0, 10)));
      $("#yesterday").innerHTML =
        "<h3>昨日道具</h3>" + ItemIcons.slot(x.key) + "<div>" + esc(label(x)) + "</div>";
    }
    const lobby = multi && (!room || ["waiting", "closed"].includes(room.phase));
    $("#setup").hidden = !lobby;
    $(".health").hidden = lobby;
    $("#tools").hidden = lobby;
    $("#duel").hidden = !racing;
    $("#roomRules").hidden = !racing;
    if (lobby) {
      lobbyView();
      return;
    }
    const { rules, category } = activeRound();
    const trinket = category === "trinket";
    const hint = s?.hint || 0;
    $("#filters").hidden = !practice;
    $("#dailyRule").hidden = mode !== "daily";
    $("#dailyHideId").checked = hideSoloId;
    if (practice)
      $("#practiceSummary").textContent =
        `${rules.seconds ? rules.seconds + " 秒" : "不限时"} · ${rules.hideIdClue ? "隐藏编号" : "显示编号"}`;
    $("#hints").textContent = 2 - hint + "/2";
    const end = multi ? room.phase === "ended" || room.pass : s.end;
    const history = multi
      ? room.history
      : s.guesses.map((key) => ({ key, cells: compare(key, s.key, rules) }));
    board(history, category, rules);
    if (multi) {
      $("#roomRules").innerHTML =
        `<b>本轮${poolModes[room.category]}</b><span>${poolFor(room.rules, room.category).length}件 · 第${room.match}场</span><span>查看规则</span>`;
      raceView();
      $("#duel").innerHTML =
        `<span>BO${room.bo} · 第${room.no}轮</span>` +
        `<b>我方 <strong>${room.score[0]} : ${room.score[1]}</strong> 对手</b>` +
        '<button class="muted-btn" data-action="leave" aria-label="退出房间">退出<span>房间</span></button>';
      if (room.phase === "ended") {
        const result = room.over
          ? room.score[0] > room.score[1]
            ? "赢得比赛！"
            : "本场落败"
          : room.result;
        $("#finish").innerHTML =
          answerHTML(
            room.answer,
            result,
            '<button class="muted-btn" data-action="replay">对局回放</button>' +
              (room.over
                ? voteButton(room.rematch)
                : '<button class="gold" data-action="next" ' +
                  (room.ready ? "disabled" : "") +
                  ">" +
                  (room.ready ? "等待对手" : "准备下一轮") +
                  "</button>"),
          ) + (room.over ? voteStatus(room.rematch) : "");
      } else if (room.pass) $("#finish").textContent = "本轮机会已用完或已放弃，等待对手完成。";
    } else {
      if (end)
        $("#finish").innerHTML = answerHTML(
          s.key,
          s.end === "win"
            ? "猜中了！共 " + s.guesses.length + " 次"
            : s.end === "time"
              ? "时间到，答案是"
              : "本局答案",
          (s.guesses.length ? '<button class="muted-btn" data-action="soloReplay">回放</button>' : "") +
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
    $("#clue").hidden = multi || !!end || !hint;
    $('[data-action="hint"]').hidden = multi;
    $('[data-action="hint"]').disabled = hint >= 2;
    $("#finish").hidden = !end;
    $("#support").hidden = $("#form").hidden = !!end;
    $q.placeholder = `${trinket ? "饰品" : "道具"}名、效果、拼音或编号…`;
    const { hideIdClue, filter } = rules;
    const examples = trinket
      ? ["受伤", "回形针", hideIdClue ? "射击" : "T12"]
      : filter === "active"
        ? ["D6", "圣经", "R键"]
        : filter === "four"
          ? ["妈刀", "圣心", "D6"]
          : ["激光", "妈刀", "D6"];
    const candidates = new Set(poolFor(rules, category));
    const picks = new Map();
    for (const t of examples) {
      const x = search(t, trinket ? "t" : "c", byKey.size).find((x) => candidates.has(x));
      if (x) picks.set(x.key, t);
    }
    for (const x of candidates) {
      if (picks.size >= 3) break;
      if (picks.has(x.key)) continue;
      const example = hideIdClue
        ? x.effects.find((word) => word.length <= 2 && ![...picks.values()].includes(word))
        : x.key.toUpperCase();
      if (example) picks.set(x.key, example);
    }
    $("#example").innerHTML = [...picks]
      .map(([key, t]) => `<button data-example="${esc(t)}">${ItemIcons.slot(key)}${esc(t)}</button>`)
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
    if (s.guesses.length) save("soloReplay", soloReplay(s));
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
    if (s && !s.end && s.rules.seconds) {
      ms = s.deadline ? s.deadline - Date.now() : s.rules.seconds * 1000;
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
    if (day() !== solos.daily.date) {
      solos.daily = solo(solos.daily.rules, null, day());
      save("daily", solos.daily);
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
    const { rules, category } = activeRound();
    const allowed = new Set(poolFor(rules, category));
    showing = search(raw, category === "trinket" ? "t" : "c", byKey.size)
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
              esc(x.effect) +
              "</em></span></button>"
            );
          })
          .join("")
      : "<p>当前题库没有匹配项，试试其他名称、效果或编号。</p>";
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
      if (s.rules.seconds && !s.deadline) s.deadline = Date.now() + s.rules.seconds * 1000;
      if (s.deadline && s.deadline <= Date.now()) {
        finish("time");
        return;
      }
      s.guesses.push(x.key);
      if (x.key === s.key) {
        finish("win");
        return;
      }
      if (s.guesses.length >= s.rules.tries) {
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
    const s = state();
    solos[mode] = solo(s.rules, s.key);
    resetInput();
    persist();
    render();
  }
  $("#dailyHideId").onchange = (e) => {
    setSoloIdHidden(e.target.checked);
    persist();
    render();
  };
  function applyPractice(rules) {
    const next = rules.mode === "trinket" ? "trinket" : "free";
    const saved = solos[next];
    // Changing only the visibility of the ID never rerolls a puzzle.
    const current = saved.rules;
    const restart =
      ["mode", "filter", "tries", "seconds"].some((key) => current[key] !== rules[key]) ||
      current.pools.length !== rules.pools.length ||
      rules.pools.some((name) => !current.pools.includes(name));
    const apply = () => {
      setSoloIdHidden(rules.hideIdClue);
      if (restart) solos[next] = solo(rules, saved.key);
      if (next !== mode) changeMode(next);
      else {
        resetInput();
        render();
      }
      persist();
    };
    if (restart && saved.guesses.length && !saved.end)
      confirm("重新开始练习？", "更改规则会结束当前的" + modes[next].title + "。", apply, "重新开始");
    else apply();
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
  async function followInvite() {
    const id = roomCode(location.hash);
    // Keep reloads and the Back button from consuming an invitation twice.
    history.replaceState(null, "", "#room");
    changeMode("room", false);
    if (!id || location.protocol === "file:") {
      toast("邀请链接无效，请向好友索取新链接");
      return;
    }
    if (session && !room) await request("state");
    if (session?.id === id) return;
    if (session && !room?.over && room?.phase !== "closed") {
      confirm(
        "切换房间？",
        "加入 " + id + " 会结束当前对局。",
        async () => {
          await leave();
          request("join", { id });
        },
        "退出并加入",
      );
      return;
    }
    if (session) await leave();
    await request("join", { id });
  }
  window.addEventListener("popstate", () => {
    if ($("dialog").open) $("dialog").close();
    if (hasInvite()) followInvite();
    else changeMode(route(), false);
  });
  const mixedTip = "开局公布类别，道具、饰品各 50%。筛选只对道具生效。";
  let roomDraft = { ...Game.defaultRules, bo: 3 };
  const editor = document.createElement("div");
  editor.id = "roomBuilder";
  function poolCount(rules) {
    const items = poolFor(rules);
    if (rules.mode !== "mixed") return items.length + " 件" + poolModes[rules.mode];
    const count = items.filter((x) => x.key[0] === "c").length;
    return `${count} 道具 + ${items.length - count} 饰品`;
  }
  function ruleSummary({ bo, rules }) {
    const { mode, filter, pools, seconds, tries, hideIdClue } = rules;
    return `<div class="rule-summary">
      <b>BO${bo}　·　每轮 ${seconds} 秒　·　${tries} 次机会</b>
      <div>${poolModes[mode]}　·　${poolCount(rules)}</div>
      ${mode === "trinket" ? "" : `<div>${itemFilters[filter]} · ${pools.length ? pools.map(esc).join("、") : "不限道具池"}</div>`}
      ${mode === "mixed" ? `<small>${mixedTip}</small>` : ""}
      ${hideIdClue ? "<div>已隐藏编号线索，仍可按编号搜索。</div>" : ""}
      <small>中文名长度按图鉴中文名计算。可按效果搜索，多个关键词用空格分隔。效果${mode === "item" ? "" : "和触发条件"}部分相同显示橙色，完全相同显示绿色。</small>
    </div>`;
  }
  function ruleEditor(draft, practice = false) {
    const field = (selector) => editor.querySelector(selector);
    const selected = () =>
      [...editor.querySelectorAll("#poolChoices input:checked")].map((input) => input.value);
    const options = (values, current, format) =>
      values
        .map(
          (value) =>
            `<option value="${value}" ${current === value ? "selected" : ""}>${format(value)}</option>`,
        )
        .join("");
    const icons = { item: "c114", trinket: "t19", mixed: "c105" };
    editor.innerHTML = `
      <div class="builder-title"><h2>${practice ? "练习规则" : "创建房间"}</h2><output id="poolCount"></output></div>
      <div class="room-modes" role="radiogroup" aria-label="题库">
      ${Object.entries(poolModes)
        .map(
          ([value, name]) =>
            `<label><input type="radio" name="mode" value="${value}" ${draft.mode === value ? "checked" : ""}>
        <span>${ItemIcons.slot(icons[value])}${name}</span></label>`,
        )
        .join("")}
      </div>
      <div id="itemOptions">
        <label class="rule-line">道具范围<select id="roomFilter">
          ${options(Object.keys(itemFilters), draft.filter, (k) => itemFilters[k])}
        </select></label>
        <details id="poolPicker">
          <summary>道具池 <span id="selectedPools"></span></summary>
          <div class="picker-tools">来自任一选中池即可<button class="muted-btn" id="clearPools">清空选择</button></div>
          <div id="poolChoices">${sources
            .map(
              (p) =>
                `<label><input type="checkbox" value="${p}" ${draft.pools.includes(p) ? "checked" : ""}><span>${p}</span></label>`,
            )
            .join("")}</div>
        </details>
      </div>
      <small id="mixedTip">${mixedTip}</small>
      <div class="limits">
        ${practice ? "" : `<label>赛制<select id="bo">${options([1, 3, 5, 7], draft.bo, (n) => "BO" + n)}</select></label>`}
        <label>每轮限时<select id="roomSeconds">${options(practice ? Game.practiceDurations : Game.durations, draft.seconds, (n) => (n ? n + " 秒" : "不限时"))}</select></label>
        <label>猜测机会<select id="roomTries">${options(Game.attempts, draft.tries, (n) => n + " 次")}</select></label>
      </div>
      <label class="id-rule">
        <input type="checkbox" id="hideIdClue" ${draft.hideIdClue ? "checked" : ""}>
        隐藏编号线索<small>${practice ? "每日与练习共用" : "仍可按编号搜索"}</small>
      </label>
      <div id="poolWarning" role="alert"></div>
      <button class="gold" data-action="${practice ? "applyRules" : "create"}">${practice ? "应用规则" : "创建房间"}</button>`;
    const submit = field(".gold");
    function update() {
      const input = {
        mode: field('[name="mode"]:checked').value,
        filter: field("#roomFilter").value,
        pools: selected(),
        seconds: +field("#roomSeconds").value,
        tries: +field("#roomTries").value,
        hideIdClue: field("#hideIdClue").checked,
      };
      if (!practice) roomDraft = { ...input, bo: +field("#bo").value };
      field("#itemOptions").hidden = input.mode === "trinket";
      field("#mixedTip").hidden = input.mode !== "mixed";
      field("#poolCount").textContent = poolCount(input);
      const chosen = input.pools;
      field("#selectedPools").textContent =
        chosen.length > 2 ? "已选 " + chosen.length + " 个池" : chosen.join("、") || "不限 · 可多选";
      field("#clearPools").disabled = !chosen.length;
      try {
        const rules = normalizeRules(input, { practice });
        field("#poolWarning").textContent = "";
        submit.disabled = false;
        return rules;
      } catch (e) {
        field("#poolWarning").textContent = e.message;
        submit.disabled = true;
      }
    }
    editor.onchange = update;
    field("#clearPools").onclick = () => {
      for (const input of editor.querySelectorAll("#poolChoices input:checked")) input.checked = false;
      update();
    };
    submit.onclick = () => {
      const rules = update();
      if (!rules) return;
      if (practice) {
        $("dialog").close();
        applyPractice(rules);
      } else request("create", { bo: roomDraft.bo, rules });
    };
    update();
    return editor;
  }
  function builder(box) {
    box.innerHTML = `<div class="join-box">
      ${ItemIcons.slot("c388")}
      <h2>加入房间</h2>
      <p>直接打开好友的邀请链接，<br>或在这里粘贴链接、输入房间码。</p>
      <div class="join-input"><input id="joinCode" placeholder="链接或六位房间码" aria-label="邀请链接或房间码" autocomplete="off">
        <button class="gold" data-action="join">加入</button></div>
      ${recentReplay()}
    </div>`;
    box.prepend(ruleEditor(roomDraft));
  }
  function lobbyView() {
    const box = $("#setup");
    if ((busy || session) && !room) {
      box.innerHTML = '<p role="status">正在连接房间…</p>';
    } else if (room?.phase === "waiting") {
      const invite = online
        ? "把邀请链接发给好友，打开链接就能加入。两人到齐后自动开局。"
        : "好友打开邀请链接即可加入。跨设备对战时，请先用局域网地址访问本站。";
      box.innerHTML =
        "<div><h2>房间码　" +
        room.id +
        "</h2>" +
        ruleSummary(room) +
        "<p>" +
        invite +
        '</p></div><div><button class="gold" data-action="share">复制邀请链接</button> <button data-action="leave">关闭房间</button></div>';
    } else if (room?.phase === "closed")
      box.innerHTML =
        '<div><h2>对方已离开</h2><button class="muted-btn" data-action="leave">返回大厅</button></div>';
    else if (location.protocol === "file:")
      box.innerHTML =
        '<div><h2>开启双人模式</h2><p>在项目目录双击 play.cmd，或运行 node server.cjs，然后从本机地址进入。单人模式可以离线游玩。</p></div><div><button class="gold" data-mode="free">先练一局</button></div>';
    else builder(box);
    if (room?.phase === "closed") box.insertAdjacentHTML("beforeend", recentReplay());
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
    if (op === "join" || op === "create") lobbyView();
    const version = ++roomVersion;
    try {
      let data = await post({
        ...session,
        match: room?.match,
        no: room?.no,
        haveReplay: poll && room?.phase === "ended",
        op,
        ...extra,
      });
      if (version !== roomVersion) return;
      if (op === "create" || op === "join") {
        session = data;
        save("session", session, sessionStorage);
        mode = "room";
        data = await post({ ...session, op: "state" });
        if (version !== roomVersion) return;
      }
      if (data.phase === "ended" && !data.replays) data.replays = room.replays;
      const stamp = JSON.stringify({ ...data, remaining: null });
      const changed = stamp !== lastRoom;
      const newRound = data.match !== room?.match || data.no !== room?.no;
      if (newRound || room?.phase !== data.phase) resetInput();
      if (data.replays?.length && (newRound || data.phase !== room?.phase))
        save("replay", data.replays);
      if (data.phase === "playing" && newRound && $("dialog").open) $("dialog").close();
      if (data.over && session.scored !== data.match) {
        session.scored = data.match;
        save("session", session, sessionStorage);
        save("matches", [...read("matches", []), data.score[0] > data.score[1]].slice(-500));
      }
      room = { ...data, until: Date.now() + data.remaining };
      lastRoom = stamp;
      if (changed) render();
    } catch (e) {
      if (version !== roomVersion) return;
      if (/不存在|房间身份无效|已过期/.test(e.message) && session) {
        clearRoom();
        render();
      }
      const message = online ? "暂时无法连接对战服务器，请稍后重试" : "请检查本地服务和网络连接";
      toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : message);
    } finally {
      if (poll) pollBusy = false;
      else busy = false;
      if (mode === "room" && !room && !poll) lobbyView();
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
    if (mode === "room" && session && room?.phase !== "closed" && !room?.rematch?.left)
      request("state");
  }, 900);
  async function copy(s, invite = false) {
    try {
      await navigator.clipboard.writeText(s);
      toast(invite ? "邀请链接已复制" : "已复制");
    } catch {
      if (invite) {
        modal(
          "<h2>复制邀请链接</h2><p>请手动复制下方链接，发给好友。</p>" +
            '<input id="inviteLink" aria-label="邀请链接" readonly value="' +
            esc(s) +
            '">',
        );
        $("#inviteLink").select();
      } else modal("<h2>复制内容</h2><pre>" + esc(s) + "</pre>");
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
      case "soloReplay":
        replay([soloReplay(s)]);
        break;
      case "recentSolo":
        replay([read("soloReplay", null)].filter(Boolean));
        break;
      case "replay":
        replay(room.replays);
        break;
      case "recent":
        replay(read("replay", []));
        break;
      case "help":
        help();
        break;
      case "practiceRules":
        modal(ruleEditor(s.rules, true));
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
        if (solos.free.end) newFree();
        break;
      case "copy":
        copy(
          "撒一把 · " +
            (mode === "daily" ? s.date : modes[mode].title) +
            " " +
            (s.end === "win" ? s.guesses.length : "X") +
            "/" +
            s.rules.tries +
            " 提示 " +
            s.hint +
            "\n" +
            s.guesses
              .map((k) =>
                compare(k, s.key, s.rules)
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
        copy(location.origin + location.pathname + "#room/" + room.id, true);
        break;
      case "rules":
        modal("<h2>房间规则</h2>" + ruleSummary(room));
        break;
      case "rematch":
        request("rematch", { wanted: !room.rematch.voted });
        break;
      case "join": {
        const id = roomCode($("#joinCode").value);
        if (id) request("join", { id });
        else toast("请粘贴邀请链接或输入六位房间码");
        break;
      }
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
  if (hasInvite()) followInvite();
  else if (session) request("state");
})();
