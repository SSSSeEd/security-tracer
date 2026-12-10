"use strict";
/* Linux section: permission diagram lab (rwx <-> number <-> ls -l, who is checked, umask arithmetic). Fictional file only. */
(function (ST) {
  const esc = ST.esc;
  const P3 = ["r", "w", "x"], VAL = [4, 2, 1], WHO = [["u", "所有者"], ["g", "グループ"], ["o", "その他"]];
  const bin = n => n.toString(2).padStart(3, "0");
  const str = d => P3.map((c, i) => d & VAL[i] ? c : "-").join("");

  ST.widget("lx-perm", {
    title: "権限の読み方：rwx・数字・誰に効くか・umask", group: "linux", name: "権限のしくみ（rwx・数字・umask）", desc: "rwx を切り替えて数字と ls -l の表示を確かめ、誰の権限が使われるか、umask の計算を見る", order: 3,
    mount(el) {
      let m = 0o644, kind = "f", actor = "o", um = 0o022, touched = false, umUsed = false;
      el.innerHTML = `<p class="cap">架空のファイル <span class="num">report.txt</span>（所有者 ayumi、グループ dev）で、権限を動かして読み方を確かめます。下の四角をタップすると切り替わります。</p>
        <div class="eyebrow">① rwx・数字・ls -l はぜんぶ同じもの</div>
        <div class="btns">${ST.segHtml("kind", [["f", "ファイル"], ["d", "ディレクトリ"]], kind)}</div>
        <div data-strip></div>
        <div class="lx-rows" data-grid></div>
        <div class="lx-cmd" data-cmd></div>
        <p class="lx-note" data-s1></p>
        <div class="btns">${[0o644, 0o755, 0o600, 0o700, 0o754, 0o666].map(v => `<button class="btn small" type="button" data-pre="${v.toString(8)}">${v.toString(8)}</button>`).join("")}</div>
        <div class="eyebrow" style="margin-top:16px">② 誰の権限が使われる？（上から見て、最初に当てはまる1組だけ）</div>
        <div class="btns">${ST.segHtml("actor", [["u", "ayumi"], ["g", "dev の人"], ["o", "それ以外"]], actor)}</div>
        <div class="lx-judge" data-judge></div>
        <div class="lx-can" data-can></div>
        <p class="lx-note" data-s2></p>
        <div class="eyebrow" style="margin-top:16px">③ umask：新しく作るときに「外す」権限</div>
        <div class="btns">${ST.segHtml("um", [["022", "022"], ["002", "002"], ["027", "027"], ["077", "077"], ["011", "011"]], "022")}</div>
        <div class="lx-um" data-um></div>
        <p class="lx-note" data-s3></p>`;
      const $ = s => el.querySelector(s);
      const CLS = ["u", "g", "o"], LONG = ["読む", "書く", "実行"];
      const draw = () => {
        const ds = [6, 3, 0].map(s => (m >> s) & 7);
        $("[data-strip]").innerHTML = `<div class="lx-strip"><div><b>${kind === "d" ? "d" : "-"}</b><small>${kind === "d" ? "dir" : "file"}</small></div>${ds.map((d, i) => `<div class="${CLS[i]}"><b>${str(d)}</b><small>${WHO[i][1]}</small></div>`).join("")}</div>`;
        $("[data-grid]").innerHTML = WHO.map(([k, n], i) => `<div class="lx-row"><div class="who">${n}</div>${P3.map((c, j) => `<button type="button" class="lx-bit" data-b="${i}${j}" aria-pressed="${!!(ds[i] & VAL[j])}" aria-label="${n}の${c}"><b>${c}</b><small>${ds[i] & VAL[j] ? "+" + VAL[j] : "0"}</small></button>`).join("")}<div class="sum">${ds[i]}</div></div>`).join("");
        $("[data-cmd]").textContent = `chmod ${m.toString(8).padStart(3, "0")} ${kind === "d" ? "ディレクトリ名" : "ファイル名"}`;
        $("[data-s1]").textContent = (kind === "d" ? "ディレクトリの r＝中の名前を並べる、w＝中のファイルを作る・消す、x＝中に入る・通り抜ける。" : "ファイルの r＝読む、w＝書く、x＝実行する。") + "　右の数字は、押した四角の数（4・2・1）の合計です。";
        const i = actor === "u" ? 0 : actor === "g" ? 1 : 2, d = ds[i];
        const q = ["ayumi 本人？（所有者）", "dev グループの人？", "どちらでもない（その他）"];
        $("[data-judge]").innerHTML = [0, 1, 2].map(k => `<div class="lx-j ${k === i ? "hit" : k < i ? "miss" : "skip"}"><span class="q">${k + 1}. ${q[k]}</span><code>${str(ds[k])}</code><span>${k === i ? "← これを使う" : k < i ? "違う" : "見ない"}</span></div>`).join("");
        $("[data-can]").innerHTML = P3.map((c, j) => `<div class="${d & VAL[j] ? "y" : "n"}"><b>${d & VAL[j] ? "○" : "×"}</b>${LONG[j]}</div>`).join("");
        $("[data-s2]").textContent = actor === "u" && ds[0] < ds[1] ? "⚠ グループの方が強くても、所有者には所有者の組だけが使われます（自分は 6 でも dev の人は 7、のような逆転が起こる）。" : "当てはまった時点で判定は終わり。後ろの組は見られません。";
        const U = um, b = kind === "d" ? 0o777 : 0o666, r = b & ~U;
        const sh = [6, 3, 0];
        $("[data-um]").innerHTML = `<span></span>${WHO.map(([, n]) => `<span class="h">${n}</span>`).join("")}` +
          `<span class="l">元（${b.toString(8)}）</span>${sh.map(s => `<span class="c">${bin((b >> s) & 7)}</span>`).join("")}` +
          `<span class="l">外す（${U.toString(8).padStart(3, "0")}）</span>${sh.map(s => `<span class="c">${bin((U >> s) & 7)}</span>`).join("")}` +
          `<span class="l">結果</span>${sh.map(s => `<span class="c r">${bin(((b & ~U) >> s) & 7)}</span>`).join("")}` +
          `<span class="l"></span>${sh.map(s => `<span class="c r">${str((r >> s) & 7)}</span>`).join("")}`;
        $("[data-s3]").textContent = `新しい${kind === "d" ? "ディレクトリ" : "ファイル"}は ${r.toString(8)}（${kind === "d" ? "d" : "-"}${str((r >> 6) & 7)}${str((r >> 3) & 7)}${str(r & 7)}）。「外す」側が 1 のビットを 0 にします。` +
          (U === 0o011 ? `引き算（${b.toString(8)} - 011）だと ${(b - U).toString(8)} になり、実際の ${r.toString(8)} と合いません。umask は引き算ではなく、ビットを外す計算です。` : "（022 なら引き算でも同じ数字になりますが、考え方はビットを外すです）");
      };
      $("[data-grid]").addEventListener("click", e => { const t = e.target.closest("[data-b]"); if (!t) return; const i = +t.dataset.b[0], j = +t.dataset.b[1]; m ^= VAL[j] << (6 - 3 * i); touched = true; draw(); });
      el.addEventListener("click", e => { const p = e.target.closest("[data-pre]"); if (p) { m = parseInt(p.dataset.pre, 8); touched = true; draw(); } });
      ST.wireSeg(el, "kind", v => { kind = v; draw(); });
      ST.wireSeg(el, "actor", v => { actor = v; draw(); });
      ST.wireSeg(el, "um", v => { um = parseInt(v, 8); umUsed = true; draw(); if (touched && umUsed) ST.markLab("lx-perm"); });
      draw();
    }
  });
})(window.ST);
