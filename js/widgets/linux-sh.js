"use strict";
/* Linux section: a tiny fake shell (everything is simulated in the browser; nothing is executed).
   Fictional users, files and dates. Messages follow the real GNU/bash wording where known. */
(function (ST) {
  const esc = ST.esc;
  const ME = { name: "ayumi", groups: ["ayumi", "dev"] };
  const MONTH = "Dec  1 09:30";
  const bytes = s => unescape(encodeURIComponent(s)).length;

  const mkWorld = (spec, cwd, umask) => {
    const fs = {};
    spec.forEach(([p, t, m, o, g, c]) => { fs[p] = { t, m, o, g, c: c || "" }; });
    return { fs, cwd, umask: umask == null ? 0o022 : umask, hist: [] };
  };
  const parent = p => p === "/" ? "/" : (p.slice(0, p.lastIndexOf("/")) || "/");
  const base = p => p.slice(p.lastIndexOf("/") + 1);
  const kids = (w, p) => Object.keys(w.fs).filter(k => k !== "/" && parent(k) === p).sort();
  const norm = (w, a) => {
    if (a === "~" || a.startsWith("~/")) a = "/home/ayumi" + a.slice(1);
    if (!a.startsWith("/")) a = w.cwd + "/" + a;
    const out = [];
    a.split("/").forEach(s => { if (!s || s === ".") return; if (s === "..") out.pop(); else out.push(s); });
    return "/" + out.join("/");
  };
  /* Only the first matching triple (owner, then group, then other) is used. */
  const triple = n => n.o === ME.name ? (n.m >> 6) & 7 : ME.groups.includes(n.g) ? (n.m >> 3) & 7 : n.m & 7;
  const can = (n, bit) => (triple(n) & bit) !== 0;
  /* Every directory above the target needs search (x) permission. Returns the first denied directory, or null. */
  const blocked = (w, p) => { let d = parent(p); const chain = []; while (d !== "/") { chain.unshift(d); d = parent(d); } for (const c of chain) if (w.fs[c] && !can(w.fs[c], 1)) return c; return null; };
  const rwx = (m, i) => { const t = (m >> (6 - 3 * i)) & 7, sp = i === 0 ? m & 0o4000 : i === 1 ? m & 0o2000 : m & 0o1000; let s = (t & 4 ? "r" : "-") + (t & 2 ? "w" : "-") + (t & 1 ? "x" : "-"); if (sp && i === 2) s = s.slice(0, 2) + (t & 1 ? "t" : "T"); return s; };
  const modeStr = n => (n.t === "d" ? "d" : "-") + rwx(n.m, 0) + rwx(n.m, 1) + rwx(n.m, 2);
  const octal = m => (m & 0o7777).toString(8).padStart(m & 0o7000 ? 4 : 3, "0");
  ST.lxMode = { modeStr, octal };

  const lsLong = (w, items) => {
    const rows = items.map(([name, n]) => [modeStr(n), String(n.t === "d" ? 2 + kids(w, name === "." ? w._cur : name).filter(k => w.fs[k].t === "d").length : 1), n.o, n.g, String(n.t === "d" ? 4096 : bytes(n.c)), MONTH, n._disp]);
    const wd = i => Math.max(...rows.map(r => r[i].length));
    const w1 = wd(1), w4 = wd(4);
    return rows.map(r => `${r[0]} ${r[1].padStart(w1)} ${r[2]} ${r[3]} ${r[4].padStart(w4)} ${r[5]} ${r[6]}`);
  };

  const chmodApply = (w, spec, old) => {
    let m = old;
    for (const part of spec.split(",")) {
      const x = /^([ugoa]*)([-+=])([rwx]*)$/.exec(part);
      if (!x) return null;
      const who = x[1] || "a", perm = (x[3].includes("r") ? 4 : 0) | (x[3].includes("w") ? 2 : 0) | (x[3].includes("x") ? 1 : 0);
      let aff = 0, bits = 0;
      [["u", 6], ["g", 3], ["o", 0]].forEach(([c, sh]) => { if (who.includes("a") || who.includes(c)) { aff |= 7 << sh; bits |= perm << sh; } });
      if (!x[1]) { aff &= ~w.umask; bits &= ~w.umask; } /* no "who": umask bits are left alone (man chmod) */
      m = x[2] === "+" ? m | bits : x[2] === "-" ? m & ~bits : (m & ~aff) | bits;
    }
    return m;
  };

  /* Runs one command line. Returns {out, err, name, flags}. */
  const run = (w, line) => {
    const argv = line.trim().split(/\s+/).filter(Boolean);
    const name = argv[0], rest = argv.slice(1);
    const flags = rest.filter(a => /^-[a-zA-Z]+$/.test(a)).join("").replace(/-/g, "");
    const args = rest.filter(a => !/^-[a-zA-Z]+$/.test(a));
    const ok = out => ({ out, err: false, name, flags, args });
    const bad = out => ({ out, err: true, name, flags, args });
    if (!name) return ok("");
    if (name === "pwd") return ok(w.cwd);
    if (name === "whoami") return ok(ME.name);
    if (name === "id") return ok("uid=1000(ayumi) gid=1000(ayumi) groups=1000(ayumi),1001(dev)");
    if (name === "echo") return ok(rest.join(" "));
    if (name === "help") return ok("使えるコマンド: pwd ls cd cat id whoami echo touch mkdir chmod umask clear\n（模擬です。実際には何も実行されません）");
    if (name === "umask") {
      if (!args.length) return ok(w.umask.toString(8).padStart(4, "0"));
      if (!/^[0-7]{1,4}$/.test(args[0])) return bad(`bash: umask: ${args[0]}: invalid octal number`);
      w.umask = parseInt(args[0], 8) & 0o777; return ok("");
    }
    if (name === "cd") {
      const t = norm(w, args[0] || "~"), n = w.fs[t], b = blocked(w, t);
      if (b) return bad(`bash: cd: ${args[0]}: Permission denied`);
      if (!n) return bad(`bash: cd: ${args[0]}: No such file or directory`);
      if (n.t !== "d") return bad(`bash: cd: ${args[0]}: Not a directory`);
      if (!can(n, 1)) return bad(`bash: cd: ${args[0]}: Permission denied`);
      w.cwd = t; return ok("");
    }
    if (name === "cat") {
      if (!args.length) return bad("cat: 引数がありません（模擬では標準入力は読みません）");
      const outs = []; let err = false;
      args.forEach(a => { const t = norm(w, a), n = w.fs[t];
        if (blocked(w, t)) { err = true; outs.push(`cat: ${a}: Permission denied`); }
        else if (!n) { err = true; outs.push(`cat: ${a}: No such file or directory`); }
        else if (n.t === "d") { err = true; outs.push(`cat: ${a}: Is a directory`); }
        else if (!can(n, 4)) { err = true; outs.push(`cat: ${a}: Permission denied`); }
        else outs.push(n.c.replace(/\n$/, "")); });
      return err ? bad(outs.join("\n")) : ok(outs.join("\n"));
    }
    if (name === "ls") {
      const target = args[0] || ".", t = norm(w, target), n = w.fs[t];
      if (!n) return bad(`ls: cannot access '${target}': No such file or directory`);
      if (blocked(w, t)) return bad(`ls: cannot access '${target}': Permission denied`);
      let items;
      if (n.t === "f") items = [[t, Object.assign({ _disp: target }, n)]];
      else {
        if (!can(n, 4)) return bad(`ls: cannot open directory '${target}': Permission denied`);
        items = kids(w, t).map(k => [k, Object.assign({ _disp: base(k) }, w.fs[k])]).filter(([k]) => flags.includes("a") || !base(k).startsWith("."));
        if (flags.includes("a")) { items.unshift([parent(t), Object.assign({ _disp: ".." }, w.fs[parent(t)])]); items.unshift([t, Object.assign({ _disp: "." }, n)]); }
        items.sort((a, b) => a[1]._disp.replace(/^\./, "").localeCompare(b[1]._disp.replace(/^\./, "")) || 0);
      }
      if (!flags.includes("l")) return ok(items.map(i => i[1]._disp).join("  "));
      w._cur = t;
      const lines = lsLong({ fs: w.fs, _cur: t }, items.map(([k, v]) => [k === t ? "." : k, v]));
      const blocks = n.t === "d" ? items.reduce((s, [, v]) => s + (v.t === "d" || bytes(v.c) > 0 ? 4 : 0), 0) : 0;
      return ok((n.t === "d" ? `total ${blocks}\n` : "") + lines.join("\n"));
    }
    if (name === "touch" || name === "mkdir") {
      if (!args.length) return bad(`${name}: missing operand`);
      const outs = []; let err = false;
      args.forEach(a => { const t = norm(w, a), par = w.fs[parent(t)];
        const deny = () => { err = true; outs.push(name === "touch" ? `touch: cannot touch '${a}': Permission denied` : `mkdir: cannot create directory '${a}': Permission denied`); };
        if (!par || par.t !== "d") { err = true; outs.push(`${name}: cannot ${name === "touch" ? "touch" : "create directory"} '${a}': No such file or directory`); return; }
        if (blocked(w, t) || !can(par, 2) || !can(par, 1)) return deny();
        if (w.fs[t]) { if (name === "mkdir") { err = true; outs.push(`mkdir: cannot create directory '${a}': File exists`); } return; }
        w.fs[t] = name === "touch" ? { t: "f", m: 0o666 & ~w.umask, o: ME.name, g: ME.groups[0], c: "" } : { t: "d", m: 0o777 & ~w.umask, o: ME.name, g: ME.groups[0], c: "" };
      });
      return err ? bad(outs.join("\n")) : ok("");
    }
    if (name === "chmod") {
      if (args.length < 2) return bad(args.length ? `chmod: missing operand after '${args[0]}'` : "chmod: missing operand");
      const spec = args[0], outs = []; let err = false;
      const oct = /^[0-7]{1,3}$/.test(spec);
      if (!oct && !/^([ugoa]*[-+=][rwx]*)(,[ugoa]*[-+=][rwx]*)*$/.test(spec)) return bad(`chmod: invalid mode: '${spec}'`);
      args.slice(1).forEach(a => { const t = norm(w, a), n = w.fs[t];
        if (blocked(w, t)) { err = true; outs.push(`chmod: cannot access '${a}': Permission denied`); return; }
        if (!n) { err = true; outs.push(`chmod: cannot access '${a}': No such file or directory`); return; }
        if (n.o !== ME.name) { err = true; outs.push(`chmod: changing permissions of '${a}': Operation not permitted`); return; }
        const nm = oct ? parseInt(spec, 8) : chmodApply(w, spec, n.m & 0o777);
        n.m = (n.m & ~0o777) | (nm & 0o777); });
      return err ? bad(outs.join("\n")) : ok("");
    }
    return bad(`bash: ${name}: command not found`);
  };
  ST.lxRun = run; ST.lxWorld = mkWorld;

  const D = (p, m, o, g) => [p, "d", m, o || "root", g || "root"];
  const F = (p, m, o, g, c) => [p, "f", m, o, g, c];
  const baseSpec = () => [D("/", 0o755), D("/home", 0o755), D("/etc", 0o755), D("/var", 0o755), D("/var/log", 0o755), D("/tmp", 0o1777), D("/root", 0o700),
    F("/etc/hostname", 0o644, "root", "root", "lab-pc\n"),
    F("/etc/shadow", 0o640, "root", "shadow", "（架空）パスワードの確認用データが入る場所。一般ユーザーには見せない\n"),
    F("/var/log/app.log", 0o644, "root", "root", "2026-12-01 09:30:12 INFO 起動しました（架空のログ）\n2026-12-01 09:31:40 WARN 設定ファイルが見つかりません\n"),
    F("/root/secret.txt", 0o600, "root", "root", "（架空）管理者だけのメモ\n"),
    D("/home/ayumi", 0o755, "ayumi", "ayumi")];
  const walkSpec = () => baseSpec().concat([
    F("/home/ayumi/notes.txt", 0o644, "ayumi", "ayumi", "今日のメモ: コマンドの練習\n"),
    F("/home/ayumi/.bashrc", 0o644, "ayumi", "ayumi", "# 例: シェルの設定ファイル（名前が . で始まる隠しファイル）\n"),
    D("/home/ayumi/memo", 0o755, "ayumi", "ayumi"), F("/home/ayumi/memo/idea.txt", 0o644, "ayumi", "ayumi", "アイデア: ログを読む練習をする\n")]);
  const chmodSpec = () => baseSpec().concat([
    D("/home/ayumi/work", 0o755, "ayumi", "ayumi"),
    F("/home/ayumi/work/report.txt", 0o644, "ayumi", "ayumi", "報告書（架空）\n"),
    F("/home/ayumi/work/deploy.sh", 0o644, "ayumi", "dev", "#!/bin/sh\necho 配備（架空）\n"),
    F("/home/ayumi/work/shared.txt", 0o666, "ayumi", "dev", "みんなで編集するメモ（架空）\n"),
    D("/home/ayumi/work/private", 0o755, "ayumi", "ayumi"), F("/home/ayumi/work/private/diary.txt", 0o644, "ayumi", "ayumi", "日記（架空）\n")]);

  const promptOf = w => "ayumi@lab:" + (w.cwd === "/home/ayumi" ? "~" : w.cwd.startsWith("/home/ayumi/") ? "~" + w.cwd.slice(11) : w.cwd) + "$";

  /* Text map of the fake file system: current dir highlighted, unreadable entries get a lock. */
  const treeHtml = w => {
    const lines = [], walk = (p, pre, last, top) => {
      const n = w.fs[p], nm = top ? "/" : base(p) + (n.t === "d" ? "/" : ""), lock = !can(n, 4) || (blocked(w, p) ? 1 : 0);
      const label = p === w.cwd ? `<span class="here">${esc(nm)}</span>` : esc(nm);
      lines.push(`<span class="m">${top ? "" : pre + (last ? "└ " : "├ ")}</span>${label} <span class="m">${octal(n.m)}</span>${lock ? ' <span class="lock">🔒</span>' : ""}`);
      const ks = n.t === "d" ? kids(w, p) : [];
      ks.forEach((k, i) => walk(k, top ? "" : pre + (last ? "  " : "│ "), i === ks.length - 1, false));
    };
    walk("/", "", true, true);
    return lines.join("\n");
  };

  /* One terminal + a list of tasks. task: {t, tpl, hint, ok(w, ev), done} */
  const term = (id, cfg) => ST.widget(id, {
    title: cfg.title, group: "linux", name: cfg.name, desc: cfg.desc, order: cfg.order,
    mount(el) {
      let w, idx, hist, hp, shown;
      const init = () => { w = mkWorld(cfg.spec(), cfg.cwd, cfg.umask); idx = 0; hist = []; hp = 0; shown = false; };
      init();
      el.innerHTML = `<p class="cap">${esc(cfg.intro)}（ファイル・ユーザー・日付はすべて架空。入力したコマンドは、このページの中の模擬で動くだけで、実際には何も実行されません）</p>
        <ol data-tasks style="padding-left:20px;margin:6px 0"></ol>
        <div data-card class="card" style="padding:10px 12px"></div>
        <div class="eyebrow">いまの場所（地図）</div><div class="lx-tree" data-tree style="max-height:220px;overflow:auto" aria-label="ディレクトリの地図"></div>
        <p class="lx-legend">オレンジ＝今いる場所 ／ 🔒＝ayumi は読めない（Permission denied）／ 右の数字＝権限</p>
        <div class="hexbox" data-log style="white-space:pre-wrap;max-height:280px;overflow:auto;margin-top:8px" aria-live="polite" role="log"></div>
        <form data-f style="display:flex;gap:6px;align-items:center;margin-top:6px"><span class="num" data-p style="white-space:nowrap;font-size:12px"></span>
          <input class="input" data-in autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="コマンド入力" style="flex:1;font-family:var(--f-mono)"></form>
        <div class="btns" style="margin-top:6px">${["/", "-", "~", ".", "*"].map(c => `<button class="btn small" type="button" data-k="${c}" aria-label="${c} を入力">${c}</button>`).join("")}<button class="btn small" type="button" data-k="↑" aria-label="前のコマンド">↑</button><button class="btn small" type="button" data-a="reset">↺ 最初から</button></div>
        <div data-vd></div>`;
      const $ = s => el.querySelector(s), log = $("[data-log]"), inp = $("[data-in]");
      const draw = () => {
        $("[data-tasks]").innerHTML = cfg.tasks.map((t, i) => `<li style="${i === idx ? "font-weight:600" : i < idx ? "color:var(--muted)" : "color:var(--muted)"}">${i < idx ? "✓ " : ""}${ST.md(t.t)}</li>`).join("");
        const t = cfg.tasks[idx];
        $("[data-card]").innerHTML = t ? `<div class="eyebrow">課題 ${idx + 1} / ${cfg.tasks.length}</div><p style="margin:2px 0">${ST.md(t.t)}</p><p class="num" style="margin:2px 0">${esc(t.tpl)}　<span class="cap">（▢を埋める）</span></p>
          <button class="btn small" type="button" data-a="hint">ヒント</button><p class="cap" data-hint style="margin:4px 0 0">${shown ? ST.md(t.hint) : ""}</p>` : `<div class="eyebrow">全課題クリア</div>`;
        $("[data-p]").textContent = promptOf(w);
        const tr = $("[data-tree]"); tr.innerHTML = treeHtml(w); const hh = tr.querySelector(".here"); if (hh) tr.scrollTop = Math.max(0, hh.offsetTop - tr.offsetTop - 60);
        const v = $("[data-vd]");
        v.innerHTML = idx >= cfg.tasks.length ? `<div class="verdict good" style="margin-top:8px">すべてクリア<p>${esc(cfg.done)}</p></div>` : "";
        if (idx >= cfg.tasks.length) ST.markLab(id);
      };
      const print = s => { log.textContent += s + "\n"; log.scrollTop = log.scrollHeight; };
      $("[data-f]").onsubmit = e => {
        e.preventDefault();
        const line = inp.value.trim(); inp.value = "";
        if (!line) return;
        hist.push(line); hp = hist.length;
        const before = promptOf(w); print(before + " " + line);
        if (line === "clear") { log.textContent = ""; return; }
        const ev = run(w, line); ev.line = line;
        if (ev.out) print(ev.out);
        const t = cfg.tasks[idx];
        if (t && t.ok(w, ev)) { print("✔ 課題クリア：" + t.done); idx++; shown = false; }
        draw();
      };
      el.addEventListener("click", e => {
        const k = e.target.closest("[data-k]"), a = e.target.closest("[data-a]");
        if (k) { if (k.dataset.k === "↑") { hp = Math.max(0, hp - 1); inp.value = hist[hp] || ""; } else { inp.value += k.dataset.k; } inp.focus(); }
        if (a && a.dataset.a === "hint") { shown = true; draw(); }
        if (a && a.dataset.a === "reset") { init(); log.textContent = ""; draw(); }
      });
      draw();
    }
  });


  /* Figure for the lesson: one ls -l line, split into tappable fields. Not listed as a lab (group "linux-fig"). */
  ST.widget("lx-lsl", {
    title: "ls -l の1行を読む", group: "linux-fig", name: "ls -l の1行", desc: "", order: 99,
    mount(el) {
      const FIELDS = [
        ["type", "-", "種類", "先頭の1文字。- はファイル、d はディレクトリ。", "u"],
        ["own", "rw-", "所有者の権限", "持ち主（ayumi）に使われる組。読む・書く。", "u"],
        ["grp", "r--", "グループの権限", "グループ（ayumi）の人に使われる組。読むだけ。", "g"],
        ["oth", "r--", "その他の権限", "上の2つに当てはまらない人に使われる組。読むだけ。", "o"],
        ["n", "1", "リンク数", "ハードリンクの数。最初は気にしなくて大丈夫。", ""],
        ["u", "ayumi", "所有者", "このファイルの持ち主。", ""],
        ["g", "ayumi", "グループ", "このファイルのグループ。", ""],
        ["sz", "39", "サイズ", "バイト数。", ""],
        ["dt", "Dec 1 09:30", "更新日時", "最後に変更された日時（架空）。", ""],
        ["nm", "notes.txt", "名前", "ファイル名。", ""]];
      let cur = "own";
      el.innerHTML = `<p class="cap">ls -l の1行（架空）。色のついた所をタップすると意味が出ます。</p>
        <div class="lx-tree" style="white-space:normal;display:flex;flex-wrap:wrap;gap:6px;align-items:center" data-line></div>
        <div class="lx-j hit" data-exp style="display:block"></div>`;
      const draw = () => {
        el.querySelector("[data-line]").innerHTML = FIELDS.map(f => `<button type="button" class="lx-bit" data-f="${f[0]}" aria-pressed="${f[0] === cur}" style="min-height:44px;padding:4px 10px;flex-direction:row;font-size:16px">${esc(f[1])}</button>`).join("");
        const f = FIELDS.find(x => x[0] === cur);
        el.querySelector("[data-exp]").innerHTML = `<b>${esc(f[2])}</b>：${esc(f[3])}`;
      };
      el.addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (b) { cur = b.dataset.f; draw(); } });
      draw();
    }
  });

  term("lx-walk", {
    title: "模擬ターミナル：ファイルの世界を歩く", name: "ファイルの世界を歩く（pwd・ls・cd・cat）", desc: "pwd・ls・cd・cat を打って、架空のLinuxの中を歩く。上から順に8課題", order: 1,
    intro: "課題のとおりにコマンドを打ってみましょう。入力欄に打って Enter（iPadは記号ボタンも使えます）。",
    spec: walkSpec, cwd: "/home/ayumi",
    done: "場所を知る（pwd）、中身を見る（ls）、移動する（cd）、読む（cat）の4つが、ファイルを調べる作業の土台です。権限で止められたときのメッセージ（Permission denied）も、次のレッスンで読み解けます。",
    tasks: [
      { t: "今いる場所（カレントディレクトリ）を表示する", tpl: "▢", hint: "「print working directory」の略です。3文字。", ok: (w, e) => e.name === "pwd" && !e.err, done: "pwd は今いる場所を絶対パスで表示します。" },
      { t: "いまの場所のファイルの名前を並べる", tpl: "▢", hint: "list の略。引数なしで打ちます。", ok: (w, e) => e.name === "ls" && !e.err && !e.flags && !e.args.length, done: "名前が . で始まるファイルは、ふつうの ls では出ません。" },
      { t: "隠しファイルも含めて、権限や持ち主まで詳しく並べる", tpl: "ls ▢", hint: "オプションは -l（詳しく）と -a（隠しも）。まとめて -la と書けます。", ok: (w, e) => e.name === "ls" && e.flags.includes("l") && e.flags.includes("a"), done: "-l が詳しい表示、-a が隠しファイルを含める指定です。左端の -rw-r--r-- が権限です（次のレッスンで読みます）。" },
      { t: "memo というディレクトリに入る", tpl: "cd ▢", hint: "cd の後ろに、ディレクトリの名前をそのまま。", ok: w => w.cwd === "/home/ayumi/memo", done: "cd は、いる場所を変えます。プロンプトの表示も変わりました。" },
      { t: "ひとつ上のディレクトリに戻る", tpl: "cd ▢", hint: "「..」は、ひとつ上を指す特別な名前です。", ok: w => w.cwd === "/home/ayumi", done: ".. は親ディレクトリ、. は今のディレクトリです。" },
      { t: "notes.txt の中身を表示する", tpl: "▢ notes.txt", hint: "concatenate の略ですが、ファイルを表示する用途でよく使います。", ok: (w, e) => e.name === "cat" && !e.err && e.args.includes("notes.txt"), done: "cat は、ファイルの中身をそのまま出力します。" },
      { t: "絶対パス（/ から始まる書き方）で /var/log に移動する", tpl: "cd ▢", hint: "先頭の / から全部書きます。", ok: w => w.cwd === "/var/log", done: "/ から書けば、今どこにいても同じ場所を指せます（絶対パス）。" },
      { t: "管理者の /root/secret.txt を読もうとして、拒否されるのを確かめる", tpl: "cat ▢", hint: "/root/secret.txt を、絶対パスでそのまま。", ok: (w, e) => e.name === "cat" && e.err && /Permission denied/.test(e.out), done: "Permission denied は「権限がない」の意味。読めないのは、守りが働いているからです。" }
    ]
  });

  term("lx-chmod", {
    title: "模擬ターミナル：権限を読んで、chmod で直す", name: "権限を直す（ls -l・chmod・umask）", desc: "chmod の数字・記号の書き方と umask を、架空のファイルで7課題。結果は ls -l で確かめる", order: 2,
    intro: "いるのは /home/ayumi/work。ファイルの持ち主は自分（ayumi）です。chmod したら、ls -l で結果を見て確かめましょう。",
    spec: chmodSpec, cwd: "/home/ayumi/work", umask: 0o022,
    done: "数字（4+2+1）と記号（u+x など）のどちらでも、同じ権限を作れます。作る前に ls -l、変えた後にも ls -l。この癖が、権限の事故を防ぎます。",
    tasks: [
      { t: "work の中のファイルを、権限つきで並べて読む", tpl: "ls ▢", hint: "-l を付けます。", ok: (w, e) => e.name === "ls" && e.flags.includes("l"), done: "report.txt は -rw-r--r--（644）。所有者は読み書き、他は読むだけです。" },
      { t: "report.txt を「所有者は読み書き、グループは読むだけ、他の人は何もできない」にする（数字で）", tpl: "chmod ▢ report.txt", hint: "所有者 4+2=6、グループ 4、その他 0。並べて 3桁。", ok: w => (w.fs["/home/ayumi/work/report.txt"].m & 0o777) === 0o640, done: "6=4+2、4=4、0=0 なので 640。" },
      { t: "deploy.sh に、所有者だけ実行できる権限を足す（記号で）", tpl: "chmod ▢ deploy.sh", hint: "u（所有者）に + で x（実行）を足します。u▢x の形。", ok: w => (w.fs["/home/ayumi/work/deploy.sh"].m & 0o111) === 0o100, done: "u+x は所有者に実行権を足します。グループとその他は変わりません。" },
      { t: "deploy.sh を「所有者 rwx、グループ r-x、その他 r--」にする（数字で）", tpl: "chmod ▢ deploy.sh", hint: "rwx=4+2+1=7、r-x=4+1=5、r--=4。", ok: w => (w.fs["/home/ayumi/work/deploy.sh"].m & 0o777) === 0o754, done: "7・5・4 で 754。計算するときは、まず rwx を 4・2・1 に置き換えます。" },
      { t: "private ディレクトリに、所有者だけ入れるようにする（700）", tpl: "chmod ▢ private", hint: "ディレクトリの x は「中に入る・通り抜ける」権限。所有者だけ rwx、他は ---。", ok: w => (w.fs["/home/ayumi/work/private"].m & 0o777) === 0o700, done: "700。これで、他の人は private の中のファイルまでたどり着けません。" },
      { t: "shared.txt の「その他」の書き込み権だけを外す（記号で。他は変えない）", tpl: "chmod ▢ shared.txt", hint: "o（その他）から - で w を外す。o▢w の形。", ok: w => (w.fs["/home/ayumi/work/shared.txt"].m & 0o777) === 0o664, done: "666 から o-w で 664。誰でも書ける状態は、事故のもとです。" },
      { t: "umask を 077 にして、new.txt を作る。new.txt が 600 になるのを確かめる", tpl: "umask ▢　→　touch new.txt　→　ls -l", hint: "新しいファイルの権限は 666 から umask のビットを引いたもの（ビット演算）。umask 077 なら 666 → 600。", ok: (w, e) => !!w.fs["/home/ayumi/work/new.txt"] && w.fs["/home/ayumi/work/new.txt"].m === 0o600 && w.umask === 0o077 && e.name === "ls" && e.flags.includes("l"), done: "umask は「作るときに外す権限」。077 だと、グループとその他の権限が全部外れます。" }
    ]
  });
})(window.ST);
