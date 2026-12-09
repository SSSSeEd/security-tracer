"use strict";
/* ACL and firewall labs (all addresses are fictional documentation ranges; nothing is sent). acl-flow first; drills, wildcard, path and stateful labs below.
   Model: Cisco IOS ACL behavior as described in the Cisco IOS Security Configuration Guide (see sources ciscoacl / ciscoaclxe / ciscoaclov):
   first match wins, implicit deny at the end, inbound = checked before the routing lookup, outbound = checked after routing to the egress interface,
   `established` = TCP ACK or RST bit set. Standard ACLs match the source address only. The model is a simplification of one router. */
(function (ST) {
  const esc = ST.esc;
  const LAN = "192.0.2.", SRV = "198.51.100.10";
  /* Packets: PC1 (192.0.2.10) <-> Server (198.51.100.10). dir "R" = LAN to server, "L" = server to LAN. */
  const PK = [
    { d: "PCからサーバーのWebへ（TCP 80。接続の最初のパケット）", dir: "R", src: LAN + "10", dst: SRV, sp: 49152, dp: 80, ack: false, want: "allow", label: "SYN→80" },
    { d: "サーバーからPCへの返事（送信元ポート80、ACKあり）", dir: "L", src: SRV, dst: LAN + "10", sp: 80, dp: 49152, ack: true, want: "allow", label: "ACK 80→" },
    { d: "PCからサーバーへ SSH（TCP 22）", dir: "R", src: LAN + "10", dst: SRV, sp: 49153, dp: 22, ack: false, want: "deny", label: "SYN→22" },
    { d: "サーバーの側からPCへ新しく接続を始める（TCP 3389、ACKなし）", dir: "L", src: SRV, dst: LAN + "10", sp: 40000, dp: 3389, ack: false, want: "deny", label: "SYN→3389" }
  ];
  /* ACEs are the data; the text shown is generated from the same object. */
  const inLan = ip => ip.startsWith(LAN);
  const ACLS = {
    none: { name: "ACLなし", aces: [] },
    A: { name: "A 拡張：LANからサーバーのWebだけ許可", aces: [
      { act: "permit", txt: "permit tcp 192.0.2.0 0.0.0.255 host 198.51.100.10 eq 80", m: p => inLan(p.src) && p.dst === SRV && p.dp === 80 }] },
    B: { name: "B 拡張：LAN宛てのTCPは established だけ許可", aces: [
      { act: "permit", txt: "permit tcp any 192.0.2.0 0.0.0.255 established", m: p => inLan(p.dst) && p.ack }] },
    D: { name: "D 標準：送信元がLANなら許可", aces: [
      { act: "permit", txt: "permit 192.0.2.0 0.0.0.255", m: p => inLan(p.src) }] },
    E: { name: "E 標準：送信元がサーバーなら拒否、他は許可", aces: [
      { act: "deny", txt: "deny host 198.51.100.10", m: p => p.src === SRV },
      { act: "permit", txt: "permit any", m: () => true }] }
  };
  const evalAcl = (key, p) => {
    const a = ACLS[key];
    if (key === "none") return { act: "allow", line: 0, note: "ACLなし（何も検査しない）" };
    for (let i = 0; i < a.aces.length; i++) if (a.aces[i].m(p)) return { act: a.aces[i].act === "permit" ? "allow" : "deny", line: i + 1, note: a.aces[i].txt };
    return { act: "deny", line: -1, note: "どの行にも一致せず、暗黙の deny" };
  };

  ST.widget("acl-flow", {
    title: "ACLの方向：in と out で、どこでパケットが検査されるか",
    group: "net", name: "ACLの方向（in/out）と返りの通信", desc: "ACLをどのインターフェースの in/out に付けるかで、通る・止まるが変わる", order: 22, motion: true,
    mount(el) {
      let ifc = "g0", sIn = "none", sOut = "none", results = [], running = false;
      el.innerHTML = `<p class="cap">架空のネットワークです（LAN 192.0.2.0/24、サーバー 198.51.100.10。どちらも文書用のアドレス帯）。ルーターR1の1つのインターフェースに、<b>in 用と out 用を1つずつ</b>付けられます。「Webだけ通し、SSHとサーバー側からの接続は止める」ようにしてください。実際の通信はしません。</p>
        <div class="stage"><svg data-fig viewBox="0 0 360 120" role="img" aria-label="PC、ルーターR1、サーバーの図。ルーターの2つのインターフェースの手前と先にACLの検査位置がある"></svg></div>
        <div class="eyebrow">ACLを付けるインターフェース</div>
        <div class="btns">${ST.segHtml("ifc", [["g0", "Gi0/0（LAN側）"], ["g1", "Gi0/1（サーバー側）"]], ifc)}</div>
        <div class="eyebrow" style="margin-top:6px">in（ルーターに入ってくるとき）に付けるACL</div>
        <div class="btns" data-sel="in"></div>
        <div class="eyebrow" style="margin-top:6px">out（ルーターから出ていくとき）に付けるACL</div>
        <div class="btns" data-sel="out"></div>
        <div class="hexbox" data-txt style="white-space:pre-wrap"></div>
        <div class="btns"><button class="btn small primary" type="button" data-a="run">▶ 通信を流す</button></div>
        <div class="scroll-x"><table class="tbl" data-tbl></table></div><div data-vd></div>`;
      const svg = el.querySelector("[data-fig]");
      const X = { pc: 36, r: 180, s: 324, g0: 135, g1: 225 }, Y = 62;
      const fig = () => {
        const slot = (x, lbl, key) => `<g><rect x="${x - 16}" y="${Y - 30}" width="32" height="14" rx="3" fill="${key !== "none" ? "var(--attack-soft)" : "none"}" stroke="${key !== "none" ? "var(--attack)" : "var(--line)"}"/><text x="${x}" y="${Y - 20}" text-anchor="middle" class="svg-m" style="font-size:8.5px">${lbl}${key !== "none" ? " " + key : ""}</text></g>`;
        const k0 = ifc === "g0", i0 = k0 ? sIn : "none", o0 = k0 ? sOut : "none", i1 = k0 ? "none" : sIn, o1 = k0 ? "none" : sOut;
        svg.innerHTML = `<line x1="${X.pc}" y1="${Y}" x2="${X.s}" y2="${Y}" class="lnk dash"/>
          <rect x="${X.g0}" y="${Y - 14}" width="${X.g1 - X.g0}" height="28" rx="6" fill="var(--surface)" stroke="currentColor"/><text x="${X.r}" y="${Y + 4}" text-anchor="middle" class="svg-t" style="font-size:10px">R1</text>
          <circle cx="${X.pc}" cy="${Y}" r="17" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/><text x="${X.pc}" y="${Y + 3}" text-anchor="middle" class="svg-t" style="font-size:9.5px">PC</text>
          <circle cx="${X.s}" cy="${Y}" r="17" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/><text x="${X.s}" y="${Y + 3}" text-anchor="middle" class="svg-t" style="font-size:9px">サーバー</text>
          <text x="${X.g0 - 20}" y="${Y + 30}" text-anchor="middle" class="svg-m" style="font-size:8.5px">Gi0/0</text><text x="${X.g1 + 20}" y="${Y + 30}" text-anchor="middle" class="svg-m" style="font-size:8.5px">Gi0/1</text>
          ${slot(X.g0 - 20, "in", i0)}${slot(X.g0 + 20, "out", o0)}${slot(X.g1 - 20, "out", o1)}${slot(X.g1 + 20, "in", i1)}`;
      };
      /* Checkpoints in travel order for each direction. R (left to right): g0 in, g1 out. L (right to left): g1 in, g0 out. */
      const checks = p => p.dir === "R" ? [{ i: "g0", d: "in", x: X.g0 - 20 }, { i: "g1", d: "out", x: X.g1 - 20 }] : [{ i: "g1", d: "in", x: X.g1 + 20 }, { i: "g0", d: "out", x: X.g0 + 20 }];
      const judge = p => {
        for (const c of checks(p)) if (c.i === ifc) { const k = c.d === "in" ? sIn : sOut; const r = evalAcl(k, p); r.where = `${c.i === "g0" ? "Gi0/0" : "Gi0/1"} ${c.d}`; r.x = c.x; r.key = k; if (r.act === "deny") return r; }
        const cs = checks(p).find(c => c.i === ifc);
        return { act: "allow", line: 0, note: "", where: cs ? `${ifc === "g0" ? "Gi0/0" : "Gi0/1"} ${cs.d}` : "", key: cs ? (cs.d === "in" ? sIn : sOut) : "none", pass: true };
      };
      const drawSel = () => {
        const keys = ["none", "A", "B", "D", "E"];
        ["in", "out"].forEach(dn => { const cur = dn === "in" ? sIn : sOut; el.querySelector(`[data-sel="${dn}"]`).innerHTML = ST.segHtml(dn, keys.map(k => [k, k === "none" ? "なし" : k]), cur);
          ST.wireSeg(el, dn, v => { if (dn === "in") sIn = v; else sOut = v; results = []; drawAll(); }); });
        const txt = k => k === "none" ? "（なし）" : ACLS[k].name + "\n" + ACLS[k].aces.map((a, i) => `  ${(i + 1) * 10} ${a.txt}`).join("\n") + "\n  （最後に見えない deny が付く）";
        el.querySelector("[data-txt]").textContent = `in  ${txt(sIn)}\nout ${txt(sOut)}`;
      };
      const drawTbl = () => {
        el.querySelector("[data-tbl]").innerHTML = `<thead><tr><th>通信</th><th>検査される位置</th><th>結果</th><th>判定した行</th></tr></thead><tbody>${PK.map((p, i) => { const r = results[i]; const ok = r && r.act === p.want;
          return `<tr><td style="min-width:170px">${esc(p.d)}<div class="date">${esc(p.src)}:${p.sp} → ${esc(p.dst)}:${p.dp}</div></td><td class="num">${r ? esc(r.where || "") : ""}</td>
          <td>${r ? `<span class="chip ${ok ? "ok" : (p.want === "deny" ? "attack" : "warn")}">${r.act === "allow" ? "通過" : "遮断"}${ok ? "" : (p.want === "deny" ? "（通ってはいけない）" : "（止まってはいけない）")}</span>` : "—"}</td>
          <td style="min-width:150px" class="num">${r ? (r.pass ? (r.key === "none" ? "ACLなし" : "全行を通過") : esc(r.note)) : ""}</td></tr>`; }).join("")}</tbody>`;
        const done = results.length === PK.length, bad = results.filter((r, i) => r.act !== PK[i].want).length;
        const v = el.querySelector("[data-vd]");
        if (!done) { v.innerHTML = ""; return; }
        if (!bad) { v.innerHTML = `<div class="verdict good">4つとも意図どおりです<p>行きは in で「Webだけ」、返りは out で「established だけ」と、向きごとに役割を分けた形です。ACLは状態を覚えないので、行きを許しても返事は別のACLで改めて許す必要があります。</p></div>`; ST.markLab("acl-flow"); }
        else { const hint = results[1].act === "deny" ? "返りの通信が止まっています。返事は送信元ポートが80で、宛先ポートは80ではありません。" : results[3].act === "allow" ? "サーバー側から始めた接続が通っています。ACKのない新しい接続だけを止めるには？" : results[2].act === "allow" ? "標準ACLは送信元しか見ないので、ポート22と80を区別できません。" : "どの位置を、どの向きの通信が通るか、図で確かめてください。";
          v.innerHTML = `<div class="verdict bad">${bad}件が意図どおりではありません<p>ヒント：${hint}</p></div>`; }
      };
      const drawAll = () => { fig(); drawSel(); drawTbl(); };
      ST.wireSeg(el, "ifc", v => { ifc = v; results = []; drawAll(); });
      el.querySelector('[data-a="run"]').onclick = async () => {
        if (running) return; running = true; results = []; drawTbl();
        for (const p of PK) {
          const r = judge(p); results.push(r); drawTbl();
          const a = p.dir === "R" ? { x: X.pc, y: Y } : { x: X.s, y: Y }, b = p.dir === "R" ? { x: X.s, y: Y } : { x: X.pc, y: Y };
          const blockAt = r.act === "deny" ? Math.min(.95, Math.max(.05, Math.abs(r.x - a.x) / Math.abs(b.x - a.x))) : null;
          await ST.flyPacket(svg, [a, { x: X.r, y: Y }, b], { label: p.label, color: p.want === "deny" ? "var(--attack)" : "var(--packet)", blockAt, alive: () => el.isConnected });
          await ST.sleep(300);
        }
        running = false;
      };
      drawAll();
    }
  });

  /* ================= shared ACL engine (used by the drills) ================= */
  const ip2n = s => s.split(".").reduce((a, x) => a * 256 + (+x), 0);
  const okIp = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every(x => +x <= 255);
  /* "any" | "host A" | "A W" | "A" (A alone = host, as the Cisco guide says an omitted wildcard is 0.0.0.0) */
  const parseAddr = str => {
    const t = String(str || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (t.length === 1 && t[0] === "any") return { t: "any" };
    if (t.length === 2 && t[0] === "host" && okIp(t[1])) return { t: "net", a: t[1], w: "0.0.0.0" };
    if (t.length === 1 && okIp(t[0])) return { t: "net", a: t[0], w: "0.0.0.0" };
    if (t.length === 2 && okIp(t[0]) && okIp(t[1])) return { t: "net", a: t[0], w: t[1] };
    return null;
  };
  const addrHit = (sp, ip) => sp.t === "any" || ((((ip2n(ip) ^ ip2n(sp.a)) & ~ip2n(sp.w)) >>> 0) === 0);

  /* Drill definitions. Each line: act (permit/deny/blank), and per kind: proto, src, dst, port. */
  const H = { pc1: ["PC1", "192.0.2.10"], pc2: ["PC2", "192.0.2.99"], adm: ["管理PC", "192.0.2.200"], out: ["外部", "203.0.113.5"] };
  const SRVIP = "198.51.100.10";
  const TASKS = {
    std: {
      title: "標準ACLを書く：送信元で通す・止める", name: "標準ACLを書く（穴埋め）", order: 23, kind: "std", prefix: "access-list 10", lines: 2, where: "Gi0/0 in",
      desc: "「PC2だけ止め、LANの他は通す」を標準ACLで書いて、パケットを流して確かめる",
      goal: "課題：LAN 192.0.2.0/24 のうち、**192.0.2.99（PC2）だけを止め**、LANの他のホストは通してください。LANの外（203.0.113.5）は止めます。ACLは Gi0/0 の in に付いています。",
      pk: [["pc1", "PCからサーバーへ", 80, "allow"], ["pc2", "PC2からサーバーへ", 80, "deny"], ["out", "外部の機器から", 80, "deny"]],
      tips: ["host 192.0.2.99", "192.0.2.0 0.0.0.255", "any"],
      hint: r => r[1] && r[1].act === "allow" ? "PC2が通っています。行は上から順に見て、最初に一致した行で決まります。PC2を止める行は、範囲の広い行より前に置きましょう。" : r[0] && r[0].act === "deny" ? "PC1が止まっています。LAN全体を許可する行（192.0.2.0 0.0.0.255）がありますか？" : "LANの外（203.0.113.5）が通っています。「permit any」は広すぎませんか？",
      done: "PC2を止める deny を先に、LAN全体の permit を後ろに置きました。標準ACLは送信元だけを見ます。最後の暗黙の deny が、LANの外を止めています。"
    },
    nat: {
      title: "NATの対象を標準ACLで選ぶ", name: "NATの対象をACLで選ぶ（穴埋め）", order: 24, kind: "std", prefix: "access-list 20", lines: 2, nat: true, where: "NAT の変換対象リスト",
      desc: "標準ACLは「止める」だけでなく「対象を選ぶ」道具にもなる。NATで変換するホストを選ぶ",
      goal: "課題：**192.0.2.0/25（192.0.2.0〜192.0.2.127）のホストだけ**を、外へ出るときにアドレス変換します。変換するホストを標準ACLの permit で選んでください。ここでの ACL は通信を止めません。permit に一致したホストが変換の対象になり、それ以外は変換されないだけです。",
      pk: [["pc1", "PC1（192.0.2.10）の送信", 80, "allow"], ["pc2", "PC2（192.0.2.99）の送信", 80, "allow"], ["adm", "管理PC（192.0.2.200）の送信", 80, "deny"]],
      tips: ["192.0.2.0 0.0.0.127", "192.0.2.0 0.0.0.255", "any"],
      hint: r => r[2] && r[2].act === "allow" ? "管理PC（.200）まで変換の対象になっています。範囲が広すぎます。/25 はホスト部が7ビットなので、ワイルドカードは 0.0.0.127 です。" : "PC1かPC2が対象から外れています。範囲が狭すぎませんか？",
      done: "ワイルドカード 0.0.0.127 で、.0〜.127 だけを対象にできました。なお、Ciscoの文書では、NATにACLを使うとき permit ip any any は使えず、変換したいアドレスだけを permit するよう説明されています。",
      yes: "変換する", no: "変換しない"
    },
    ext: {
      title: "拡張ACLを書く：Webは通し、SSHは止める", name: "拡張ACLを書く（穴埋め）", order: 25, kind: "ext", prefix: "access-list 100", lines: 3, where: "Gi0/0 in",
      desc: "送信元・宛先・ポートまで見る拡張ACLを穴埋めで書いて、パケットを流して確かめる",
      goal: "課題：LAN 192.0.2.0/24 から、サーバー 198.51.100.10 の **Web（TCP 80）だけを通し**、SSH（22）は止めます。ただし **PC2（192.0.2.99）は Web も不可**です。LANの外も止めます。ACLは Gi0/0 の in に付いています。",
      pk: [["pc1", "PC1 → サーバーの Web", 80, "allow"], ["pc1", "PC1 → サーバーの SSH", 22, "deny"], ["pc2", "PC2 → サーバーの Web", 80, "deny"], ["out", "外部 → サーバーの Web", 80, "deny"]],
      tips: ["any", "host 192.0.2.99", "192.0.2.0 0.0.0.255", "host 198.51.100.10"],
      hint: r => r[2] && r[2].act === "allow" ? "PC2のWebが通っています。PC2を止める行を、LAN全体を許可する行より前に置きましょう。" : r[1] && r[1].act === "allow" ? "SSHが通っています。permit の宛先ポートを 80 に絞りましたか？" : r[0] && r[0].act === "deny" ? "PC1のWebが止まっています。permit の送信元・宛先・ポートが、このパケットに一致していますか？" : "LANの外が通っています。「permit ip any any」のような広い行はありませんか？",
      done: "行の順番（具体的な deny を先に）と、宛先ポートで条件を絞ることができました。拡張ACLは、送信元・宛先・プロトコル・ポートまで見られます。"
    }
  };
  const ACT = [["", "（空）"], ["permit", "permit"], ["deny", "deny"]];
  const evalLines = (task, lines, p) => {
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i]; if (!L.act) continue;
      let hit = addrHit(L.src, p.src);
      if (task.kind === "ext") hit = hit && (L.proto === "ip" || L.proto === "tcp") && addrHit(L.dst, p.dst) && (L.port === "" || L.proto === "tcp" && +L.port === p.dp);
      if (hit) return { act: L.act === "permit" ? "allow" : "deny", line: i + 1 };
    }
    return { act: "deny", line: -1 };
  };
  const mkDrill = (key, T) => ST.widget("acl-" + key, {
    title: T.title, group: "net", name: T.name, desc: T.desc, order: T.order, motion: true,
    mount(el) {
      const ext = T.kind === "ext";
      const lines = Array.from({ length: T.lines }, () => ({ act: "", proto: "tcp", src: "", dst: "", port: "" }));
      const dl = "dl-" + key + Math.random().toString(36).slice(2, 6);
      const hosts = [...new Set(T.pk.map(x => x[0]))];
      let results = [], running = false;
      const bold = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
      el.innerHTML = `<p class="cap">${bold(T.goal)}（アドレスはすべて架空の文書用の帯です。実際の通信はしません）</p>
        <div class="stage"><svg data-fig viewBox="0 0 360 130" role="img" aria-label="ホストからルーターを通ってサーバーへ向かう図"></svg></div>
        <datalist id="${dl}">${T.tips.map(t => `<option value="${esc(t)}">`).join("")}</datalist>
        <div class="eyebrow">${esc(T.where)}：<span class="num">${esc(T.prefix)}</span> の続きを入力（空の行は無視されます）</div>
        <div data-lines></div>
        <p class="cap" style="margin:4px 0">入力の例：<span class="num">${T.tips.map(esc).join("</span> ／ <span class=\"num\">")}</span></p>
        <div class="hexbox" data-cfg style="white-space:pre-wrap"></div>
        <div class="btns"><button class="btn small primary" type="button" data-a="run">▶ パケットを流す</button></div>
        <div data-err></div><div class="scroll-x"><table class="tbl" data-tbl></table></div><div data-vd></div>`;
      const rows = el.querySelector("[data-lines]");
      rows.innerHTML = lines.map((L, i) => `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0" data-row="${i}">
        <span class="num" style="min-width:20px">${(i + 1) * 10}</span>
        <select class="input" style="width:auto" data-f="act" aria-label="${i + 1}行目の動作">${ACT.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>
        ${ext ? `<select class="input" style="width:auto" data-f="proto" aria-label="プロトコル"><option value="tcp">tcp</option><option value="ip">ip</option></select>` : ""}
        <input class="input" style="flex:1;min-width:130px" data-f="src" list="${dl}" placeholder="${ext ? "送信元" : "送信元アドレス"}" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="送信元">
        ${ext ? `<input class="input" style="flex:1;min-width:130px" data-f="dst" list="${dl}" placeholder="宛先" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="宛先">
        <span class="num">eq</span><input class="input" style="width:64px" data-f="port" inputmode="numeric" placeholder="ポート" aria-label="宛先ポート（空なら指定なし）">` : ""}</div>`).join("");
      const sync = () => {
        ST.$$("[data-row]", el).forEach(r => { const L = lines[+r.dataset.row]; ST.$$("[data-f]", r).forEach(f => { L[f.dataset.f] = f.value; }); });
        el.querySelector("[data-cfg]").textContent = lines.filter(L => L.act).map(L => `${T.prefix} ${L.act}${ext ? " " + L.proto : ""} ${L.src || "□"}${ext ? " " + (L.dst || "□") + (L.port ? " eq " + L.port : "") : ""}`).join("\n") + (lines.some(L => L.act) ? "\n（最後に見えない deny が付く）" : "（まだ何も書いていません）");
      };
      el.addEventListener("input", e => { if (e.target.dataset && e.target.dataset.f) { sync(); results = []; drawTbl(); } });
      el.addEventListener("change", e => { if (e.target.dataset && e.target.dataset.f) { sync(); results = []; drawTbl(); } });
      const svg = el.querySelector("[data-fig]");
      const X = { h: 36, r: 180, s: 324, chk: 135 }, hy = h => hosts.length < 2 ? 65 : 22 + hosts.indexOf(h) * (86 / (hosts.length - 1));
      const fig = () => { svg.innerHTML = `<rect x="${X.chk}" y="44" width="90" height="42" rx="6" fill="var(--surface)" stroke="currentColor"/><text x="${X.r}" y="69" text-anchor="middle" class="svg-t" style="font-size:10px">R1</text>
        <rect x="${X.chk - 10}" y="40" width="10" height="50" rx="2" fill="var(--attack-soft)" stroke="var(--attack)"/><text x="${X.chk - 6}" y="102" text-anchor="middle" class="svg-m" style="font-size:8.5px">${T.nat ? "NAT" : "in"}</text>
        ${hosts.map(h => `<line x1="${X.h}" y1="${hy(h)}" x2="${X.chk - 10}" y2="65" class="lnk dash"/><circle cx="${X.h}" cy="${hy(h)}" r="15" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/><text x="${X.h}" y="${hy(h) + 3}" text-anchor="middle" class="svg-t" style="font-size:8.5px">${H[h][0]}</text>`).join("")}
        <line x1="${X.chk + 90}" y1="65" x2="${X.s}" y2="65" class="lnk dash"/><circle cx="${X.s}" cy="65" r="17" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/><text x="${X.s}" y="68" text-anchor="middle" class="svg-t" style="font-size:9px">サーバー</text>`; };
      const drawTbl = () => {
        el.querySelector("[data-tbl]").innerHTML = `<thead><tr><th>通信</th><th>結果</th><th>判定</th></tr></thead><tbody>${T.pk.map((p, i) => { const r = results[i], ok = r && r.act === p[3];
          return `<tr><td style="min-width:150px">${esc(p[1])}<div class="date">${H[p[0]][1]} → ${T.nat ? "（外へ）" : SRVIP + ":" + p[2]}</div></td>
          <td>${r ? `<span class="chip ${ok ? "ok" : "warn"}">${r.act === "allow" ? (T.nat ? T.yes : "通過") : (T.nat ? T.no : "遮断")}${ok ? "" : "（意図と違う）"}</span>` : "—"}</td>
          <td class="num">${r ? (r.line > 0 ? r.line * 10 + "行目に一致" : "どの行にも一致しない" + (T.nat ? "" : "→暗黙の deny")) : ""}</td></tr>`; }).join("")}</tbody>`;
        const v = el.querySelector("[data-vd]");
        if (results.length !== T.pk.length) { v.innerHTML = ""; return; }
        const bad = results.filter((r, i) => r.act !== T.pk[i][3]).length;
        v.innerHTML = bad ? `<div class="verdict bad">${bad}件が意図と違います<p>ヒント：${esc(T.hint(results))}</p></div>` : `<div class="verdict good">すべて意図どおりです<p>${esc(T.done)}</p></div>`;
        if (!bad) ST.markLab("acl-" + key);
      };
      el.querySelector('[data-a="run"]').onclick = async () => {
        if (running) return; sync();
        const errs = []; const parsed = [];
        lines.forEach((L, i) => { if (!L.act) { parsed.push({ act: "" }); return; }
          const s = parseAddr(L.src), d = ext ? parseAddr(L.dst) : { t: "any" };
          if (!s) errs.push(`${(i + 1) * 10}行目：送信元の書き方が違います（例：host 192.0.2.99 ／ 192.0.2.0 0.0.0.255 ／ any）`);
          if (ext && !d) errs.push(`${(i + 1) * 10}行目：宛先の書き方が違います（例：host 198.51.100.10 ／ any）`);
          if (ext && L.port && (!/^\d{1,5}$/.test(L.port) || +L.port > 65535)) errs.push(`${(i + 1) * 10}行目：ポートは数字で入力してください`);
          if (ext && L.port && L.proto === "ip") errs.push(`${(i + 1) * 10}行目：ポートを指定するときのプロトコルは tcp にします`);
          parsed.push({ act: L.act, proto: L.proto, src: s, dst: d, port: L.port }); });
        const eb = el.querySelector("[data-err]");
        if (!parsed.some(L => L.act)) errs.push("ACLが空です。1行以上書いてください（空のACLは、何も一致せず暗黙の deny になります）");
        eb.innerHTML = errs.length ? `<div class="verdict bad"><p>${errs.map(esc).join("<br>")}</p></div>` : "";
        if (errs.some(e => !e.startsWith("ACLが空"))) return;
        running = true; results = []; drawTbl();
        for (const q of T.pk) {
          const p = { src: H[q[0]][1], dst: SRVIP, dp: q[2] };
          const r = evalLines(T, parsed, p); results.push(r); drawTbl();
          const a = { x: X.h, y: hy(q[0]) }, mid = { x: X.r, y: 65 }, b = { x: X.s, y: 65 };
          const blockAt = r.act === "deny" && !T.nat ? 0.3 : null;
          await ST.flyPacket(svg, [a, mid, b], { label: ":" + q[2], color: q[3] === "deny" ? "var(--attack)" : "var(--packet)", blockAt, alive: () => el.isConnected });
          await ST.sleep(250);
        }
        running = false;
      };
      fig(); sync(); drawTbl();
    }
  });
  Object.keys(TASKS).forEach(k => mkDrill(k, TASKS[k]));

  /* ================= acl-wild: which addresses does a wildcard mask match? ================= */
  ST.widget("acl-wild", {
    title: "ワイルドカードマスク：どのアドレスが一致するか",
    group: "net", name: "ワイルドカードマスクの色分け", desc: "アドレスとワイルドカードを選ぶと、どのホストが一致するかをビットで見られる", order: 26,
    mount(el) {
      const PRE = [["a", "192.0.2.0 0.0.0.255"], ["b", "192.0.2.0 0.0.0.127"], ["c", "192.0.2.16 0.0.0.15"], ["d", "192.0.2.5 0.0.0.0"], ["e", "192.0.2.0 0.0.1.255"]];
      const SAMPLE = ["192.0.2.5", "192.0.2.20", "192.0.2.99", "192.0.2.200", "192.0.3.10", "198.51.100.10"];
      let cur = "a";
      el.innerHTML = `<p class="cap">ワイルドカードマスクは、アドレスの各ビットを「比べる」か「比べない」かを決める印です。ここでは<b>0 のビット＝比べる、1 のビット＝比べない</b>として計算します（授業での説明と同じ見方です。【出典なし(AI)】公式ページでは未確認で、AIの知識による説明です）。表示は3番目と4番目の数字だけで、1番目と2番目は全部比べます。</p>
        <div class="eyebrow">アドレスとワイルドカード</div><div class="btns">${ST.segHtml("wp", PRE.map(([k, v]) => [k, v]), cur)}</div>
        <div data-out></div>`;
      const bits = n => n.toString(2).padStart(8, "0");
      const upd = () => {
        const [A, W] = PRE.find(p => p[0] === cur)[1].split(" "), sp = parseAddr(A + " " + W), a = A.split(".").map(Number), w = W.split(".").map(Number);
        const head = `<div class="hexbox" style="white-space:pre-wrap">アドレス       ${A}\nワイルドカード ${W}\n3番目 ${bits(a[2])}  4番目 ${bits(a[3])}\n印     ${bits(w[2]).replace(/0/g, "比").replace(/1/g, "－")}  ${bits(w[3]).replace(/0/g, "比").replace(/1/g, "－")}   （比＝比べる、－＝比べない）</div>`;
        const rows = SAMPLE.map(h => { const o = h.split(".").map(Number), hit = addrHit(sp, h);
          const cell = i => [...bits(o[i])].map((c, k) => { const wb = bits(w[i])[k], ab = bits(a[i])[k]; return wb === "1" ? `<span style="opacity:.4">${c}</span>` : `<span style="color:${c === ab ? "var(--ok)" : "var(--attack)"};font-weight:700">${c}</span>`; }).join("");
          const hd = (o[0] === a[0] && o[1] === a[1]) ? "" : `<span style="color:var(--attack)">1・2番目が違う</span> `;
          return `<tr><td class="num">${h}</td><td class="num">${hd}${cell(2)} ${cell(3)}</td><td><span class="chip ${hit ? "ok" : "attack"}">${hit ? "一致" : "不一致"}</span></td></tr>`; }).join("");
        el.querySelector("[data-out]").innerHTML = head + `<div class="scroll-x"><table class="tbl"><thead><tr><th>ホスト</th><th>3・4番目のビット</th><th>結果</th></tr></thead><tbody>${rows}</tbody></table></div>
          <p class="cap">緑＝比べて同じ、赤＝比べて違う、薄い数字＝比べない。比べるビットが1つでも違えば不一致です。</p>`;
        if (cur === "c") ST.markLab("acl-wild");
      };
      ST.wireSeg(el, "wp", v => { cur = v; upd(); });
      upd();
    }
  });

  /* ================= acl-path: where in/out checks happen on the router ================= */
  ST.widget("acl-path", {
    title: "ルーターの中で、ACLはどこで検査されるか",
    group: "net", name: "ACLの検査位置（in→ルーティング→out）", desc: "パケットがルーターを通る順番と、in/out の検査位置を番号つきで見る", order: 27, motion: true,
    mount(el) {
      let sc = "pass", running = false;
      const ST_ = [["①", "入る"], ["②", "in のACL"], ["③", "ルーティング"], ["④", "out のACL"], ["⑤", "出る"]];
      const NOTE = ["パケットがルーターのインターフェースに届く。", "**in のACL**で検査する（Ciscoの文書：入ってきたパケットは、ルーティングの前に検査される）。", "**宛先を見て出口のインターフェースを決める**（ルーティングテーブルの検索）。", "**out のACL**で検査する（Ciscoの文書：ルーティングして出力インターフェースへ送った後に検査される）。", "ACLを通ったパケットが、リンクへ出ていく。"];
      el.innerHTML = `<p class="cap">1台のルーターの中を、パケットが通る順番です（説明用に単純化しています）。止まる場所を選んで、流してみてください。</p>
        <div class="eyebrow">ACLの結果</div><div class="btns">${ST.segHtml("sc", [["pass", "どちらも許可"], ["in", "in で拒否"], ["out", "out で拒否"]], sc)}</div>
        <div class="stage"><svg data-fig viewBox="0 0 360 80" role="img" aria-label="入る、inのACL、ルーティング、outのACL、出る の5段階の図"></svg></div>
        <div class="btns"><button class="btn small primary" type="button" data-a="run">▶ 流す</button></div>
        <div class="hexbox" data-cap style="white-space:pre-wrap">「流す」を押すと、番号の順に進みます。</div>`;
      const svg = el.querySelector("[data-fig]"), cx = i => 34 + i * 73;
      const draw = (hi, stopAt) => { svg.innerHTML = `<line x1="0" y1="40" x2="360" y2="40" class="lnk dash"/>` + ST_.map(([n, t], i) => { const acl = i === 1 || i === 3, st = stopAt === i, col = st ? "var(--attack)" : (hi === i ? "var(--packet)" : (acl ? "var(--attack)" : "var(--line)"));
        return `<g><rect x="${cx(i) - 32}" y="22" width="64" height="36" rx="6" fill="${st ? "var(--attack-soft)" : "var(--surface)"}" stroke="${col}" stroke-width="${hi === i || st ? 2.2 : 1.2}"/><text x="${cx(i)}" y="37" text-anchor="middle" class="svg-t" style="font-size:12px">${n}</text><text x="${cx(i)}" y="51" text-anchor="middle" class="svg-t" style="font-size:9px">${t}</text></g>`; }).join(""); };
      const cap = (i, extra) => { el.querySelector("[data-cap]").innerHTML = `${ST_[i][0]} ${esc(NOTE[i]).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}${extra ? "\n" + esc(extra) : ""}`; };
      ST.wireSeg(el, "sc", v => { sc = v; draw(-1, -1); });
      el.querySelector('[data-a="run"]').onclick = async () => {
        if (running) return; running = true; let stop = -1;
        for (let i = 0; i < 5; i++) {
          draw(i, -1); cap(i);
          if (i > 0) await ST.flyPacket(svg, [{ x: cx(i - 1), y: 40 }, { x: cx(i), y: 40 }], { label: "", ms: 500, alive: () => el.isConnected });
          await ST.sleep(500);
          if ((i === 1 && sc === "in") || (i === 3 && sc === "out")) { stop = i; draw(i, i); el.querySelector("[data-cap]").innerHTML = `${ST_[i][0]} ${i === 1 ? "in" : "out"} のACLで<b>拒否</b>。ここで止まる。` + (i === 1 ? "\nルーティングには進みません（in は、ルーティングの前に検査されるため）。" : "\nルーティングは済んでいますが、リンクへは出ていきません。"); break; }
        }
        if (stop < 0) { draw(4, -1); ST.markLab("acl-path"); }
        running = false;
      };
      draw(-1, -1);
    }
  });

  /* ================= fw-state: stateless ACL vs stateful firewall ================= */
  ST.widget("fw-state", {
    title: "返りの通信：ACLは覚えない、ステートフルFWは覚える",
    group: "net", name: "ステートフルFW（返りの通信）", desc: "返りの通信を止めてしまう失敗と、状態を覚える仕組みでの解決を比べる", order: 28, motion: true,
    mount(el) {
      const PC = "192.0.2.10", S = "198.51.100.10";
      const PK = [
        { n: "①", d: "PC → サーバーの Web（接続の最初）", dir: "out", src: PC, dst: S, sp: 49152, dp: 80, ack: false, want: "allow", label: "①SYN" },
        { n: "②", d: "サーバー → PC の返事（①への返り、ACKあり）", dir: "in", src: S, dst: PC, sp: 80, dp: 49152, ack: true, want: "allow", label: "②ACK" },
        { n: "③", d: "外部の機器が、PCへ新しく接続しようとする（3389、ACKなし）", dir: "in", src: "203.0.113.9", dst: PC, sp: 40000, dp: 3389, ack: false, want: "deny", label: "③SYN" },
        { n: "④", d: "記録のない、ACKだけのパケット（サーバーから、見覚えのない通信）", dir: "in", src: S, dst: PC, sp: 80, dp: 50000, ack: true, want: "deny", label: "④ACK" }
      ];
      let mode = "acl", rule = "deny", results = [], table = [], running = false;
      const RULES = { deny: "（なし＝外側の in は何も許可しない。暗黙の deny だけ）", est: "permit tcp any 192.0.2.0 0.0.0.255 established" };
      el.innerHTML = `<p class="cap">架空の会社の出口です（PC 192.0.2.10、サーバー 198.51.100.10）。内側から始めた通信の<b>返事は通し</b>、外から新しく始まる通信は<b>止める</b>ようにしてください。内側から外への通信（①）は、どの方法でも許可されています。</p>
        <div class="stage"><svg data-fig viewBox="0 0 360 100" role="img" aria-label="PC、ファイアウォール、外側のサーバーの図"></svg></div>
        <div class="eyebrow">外側から入ってくる通信の守り方</div>
        <div class="btns">${ST.segHtml("md", [["acl", "ACL（状態を覚えない）"], ["st", "ステートフル（覚える）"]], mode)}</div>
        <div data-rule></div>
        <div class="btns" style="margin-top:8px"><button class="btn small primary" type="button" data-a="run">▶ ①〜④を流す</button></div>
        <div class="scroll-x"><table class="tbl" data-tbl></table></div><div data-ct></div><div data-vd></div>`;
      const svg = el.querySelector("[data-fig]"), X = { pc: 36, fw: 180, s: 324 };
      const fig = () => { svg.innerHTML = `<line x1="${X.pc}" y1="50" x2="${X.s}" y2="50" class="lnk dash"/><rect x="${X.fw - 8}" y="14" width="16" height="72" rx="3" fill="var(--attack-soft)" stroke="var(--attack)"/><text x="${X.fw}" y="10" text-anchor="middle" class="svg-m" style="font-size:9px">FW（外側の入口）</text>
        <circle cx="${X.pc}" cy="50" r="17" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/><text x="${X.pc}" y="53" text-anchor="middle" class="svg-t" style="font-size:9.5px">PC</text>
        <circle cx="${X.s}" cy="50" r="17" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/><text x="${X.s}" y="53" text-anchor="middle" class="svg-t" style="font-size:9px">外側</text>`; };
      const drawRule = () => { el.querySelector("[data-rule]").innerHTML = mode === "acl" ? `<div class="eyebrow" style="margin-top:6px">外側の in に付けるACL</div><div class="btns">${ST.segHtml("rl", [["deny", "付けない（何も許可しない）"], ["est", "established を許可"]], rule)}</div><div class="hexbox" style="white-space:pre-wrap">${esc(RULES[rule])}</div>` : `<div class="hexbox" style="white-space:pre-wrap">内側→外側の通信を「検査（inspect）」する。\n通信が始まると、接続の表に記録し、その返事だけを通す。</div>`;
        if (mode === "acl") ST.wireSeg(el, "rl", v => { rule = v; reset(); }); };
      const judge = p => {
        if (p.dir === "out") { if (mode === "st") table.push({ a: p.src + ":" + p.sp, b: p.dst + ":" + p.dp }); return { act: "allow", note: "内側から外側。許可" + (mode === "st" ? "（接続の表に記録）" : "") }; }
        if (mode === "acl") { if (rule === "est") return p.ack ? { act: "allow", note: "ACKが立っているので established に一致" } : { act: "deny", note: "ACKなし（新しい接続）。暗黙の deny" }; return { act: "deny", note: "何も許可していないので暗黙の deny" }; }
        const hit = table.some(t => t.a === p.dst + ":" + p.dp && t.b === p.src + ":" + p.sp);
        return hit ? { act: "allow", note: "接続の表にある通信の返事" } : { act: "deny", note: "接続の表にない通信" };
      };
      const draw = () => {
        el.querySelector("[data-tbl]").innerHTML = `<thead><tr><th>通信</th><th>結果</th><th>理由</th></tr></thead><tbody>${PK.map((p, i) => { const r = results[i], ok = r && r.act === p.want;
          return `<tr><td style="min-width:160px"><b>${p.n}</b> ${esc(p.d)}<div class="date">${p.src}:${p.sp} → ${p.dst}:${p.dp}</div></td><td>${r ? `<span class="chip ${ok ? "ok" : (p.want === "deny" ? "attack" : "warn")}">${r.act === "allow" ? "通過" : "遮断"}${ok ? "" : (p.want === "deny" ? "（通ってはいけない）" : "（止まってはいけない）")}</span>` : "—"}</td><td style="min-width:140px">${r ? esc(r.note) : ""}</td></tr>`; }).join("")}</tbody>`;
        el.querySelector("[data-ct]").innerHTML = mode === "st" ? `<div class="eyebrow" style="margin-top:8px">接続の表</div><div class="hexbox" style="white-space:pre-wrap">${table.length ? table.map(t => `${t.a} ⇄ ${t.b}`).join("\n") : "（まだ記録なし）"}</div>` : "";
        const v = el.querySelector("[data-vd]");
        if (results.length !== PK.length) { v.innerHTML = ""; return; }
        const bad = results.filter((r, i) => r.act !== PK[i].want).length;
        if (!bad) { v.innerHTML = `<div class="verdict good">4つとも意図どおりです<p>ステートフルFWは、通信の状態を接続の表に記録し、記録のある返事だけを通します（NIST SP 800-41）。②は通り、③と④は表にないので止まりました。</p></div>`; ST.markLab("fw-state"); }
        else v.innerHTML = `<div class="verdict bad">${bad}件が意図と違います<p>ヒント：${results[1].act === "deny" ? "返事（②）が止まっています。ACLは通信を覚えないので、行き（①）を許可しても、返りは別に許可が要ります。" : results[3].act === "allow" ? "④が通っています。established は、ACKかRSTのビットだけを見ます。そのビットが付いていれば、記録のない通信でも一致します。" : "どこで止まるか、理由の欄を確認してください。"}</p></div>`;
      };
      const reset = () => { results = []; table = []; draw(); };
      ST.wireSeg(el, "md", v => { mode = v; drawRule(); reset(); });
      el.querySelector('[data-a="run"]').onclick = async () => {
        if (running) return; running = true; results = []; table = []; draw();
        for (const p of PK) {
          const r = judge(p); results.push(r); draw();
          const a = p.dir === "out" ? { x: X.pc } : { x: X.s }, b = p.dir === "out" ? { x: X.s } : { x: X.pc };
          await ST.flyPacket(svg, [{ x: a.x, y: 50 }, { x: X.fw, y: 50 }, { x: b.x, y: 50 }], { label: p.label, color: p.want === "deny" ? "var(--attack)" : "var(--packet)", blockAt: r.act === "deny" ? 0.5 : null, alive: () => el.isConnected });
          await ST.sleep(250);
        }
        running = false;
      };
      fig(); drawRule(); draw();
    }
  });
})(window.ST);
