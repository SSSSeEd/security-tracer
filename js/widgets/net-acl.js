"use strict";
/* ACL direction lab (all addresses are fictional documentation ranges; nothing is sent).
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
})(window.ST);
