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
      el.innerHTML = `<p class="cap">架空のファイル <span class="num">report.txt</span>（所有者 ayumi、グループ dev）で、権限を動かして読み方を確かめます。</p>
        <div class="eyebrow">① rwx と数字と ls -l</div>
        <div class="btns">${ST.segHtml("kind", [["f", "ファイル"], ["d", "ディレクトリ"]], kind)}</div>
        <div class="scroll-x"><table class="tbl"><thead><tr><th></th>${P3.map(c => `<th>${c}</th>`).join("")}<th>数字</th></tr></thead><tbody data-grid></tbody></table></div>
        <div class="hexbox" data-s1 style="white-space:pre-wrap"></div>
        <div class="btns">${[0o644, 0o755, 0o600, 0o700, 0o754, 0o666].map(v => `<button class="btn small" type="button" data-pre="${v.toString(8)}">${v.toString(8)}</button>`).join("")}</div>
        <div class="eyebrow" style="margin-top:14px">② 誰の権限が使われる？（最初に当てはまる1組だけ）</div>
        <div class="btns">${ST.segHtml("actor", [["u", "ayumi（所有者）"], ["g", "dev の人"], ["o", "それ以外の人"]], actor)}</div>
        <div class="hexbox" data-s2 style="white-space:pre-wrap"></div>
        <div class="eyebrow" style="margin-top:14px">③ umask：新しく作るときに外す権限</div>
        <div class="btns">${ST.segHtml("um", [["022", "022"], ["002", "002"], ["027", "027"], ["077", "077"], ["011", "011"]], "022")}</div>
        <div class="hexbox" data-s3 style="white-space:pre-wrap"></div>`;
      const $ = s => el.querySelector(s);
      const draw = () => {
        $("[data-grid]").innerHTML = WHO.map(([k, n], i) => { const d = (m >> (6 - 3 * i)) & 7;
          return `<tr><td>${n}</td>${P3.map((c, j) => `<td><input type="checkbox" data-b="${i}${j}" ${d & VAL[j] ? "checked" : ""} aria-label="${n}の${c}"></td>`).join("")}<td class="num">${d}</td></tr>`; }).join("");
        const ds = [6, 3, 0].map(s => (m >> s) & 7);
        $("[data-s1]").textContent = `ls -l の表示   ${kind === "d" ? "d" : "-"}${ds.map(str).join("")}\n` +
          ds.map((d, i) => `${WHO[i][1].padEnd(5, "　")} ${str(d)} = ${P3.map((c, j) => d & VAL[j] ? VAL[j] : 0).join(" + ")} = ${d}`).join("\n") + `\nchmod ${m.toString(8).padStart(3, "0")} ${kind === "d" ? "ディレクトリ名" : "ファイル名"}\n` +
          (kind === "d" ? "ディレクトリの r は「中の名前を並べる」、w は「中のファイルを作る・消す」、x は「中に入る・通り抜ける」。" : "ファイルの r は読む、w は書く、x は実行する。");
        const i = actor === "u" ? 0 : actor === "g" ? 1 : 2, d = ds[i], names = { u: "所有者", g: "グループ", o: "その他" };
        $("[data-s2]").textContent = `この人に使われる組：${names[actor]}（${str(d)}）\n` + P3.map((c, j) => `${["読む", "書く", "実行する"][j].padEnd(5, "　")}${d & VAL[j] ? "できる" : "できない"}`).join("\n") +
          (actor === "u" && ds[0] < ds[1] ? "\n⚠ グループの方が強くても、所有者には所有者の組だけが使われます（自分は 6 でも dev の人は 7、のような逆転が起こる）。" : actor === "g" ? "\n※ 所有者でなく、グループに入っている人のとき、この組が使われます。" : actor === "o" ? "\n※ 所有者でもグループでもない人に、この組が使われます。" : "");
        const U = um, b = kind === "d" ? 0o777 : 0o666, r = b & ~U;
        $("[data-s3]").textContent = `新しい${kind === "d" ? "ディレクトリ" : "ファイル"}：${b.toString(8)} & ~${U.toString(8).padStart(3, "0")}\n` +
          [6, 3, 0].map(s => { const bd = (b >> s) & 7, ud = (U >> s) & 7; return `${bin(bd)} & ~${bin(ud)} = ${bin(bd & ~ud & 7)}  （${bd} → ${(bd & ~ud) & 7}）`; }).join("\n") +
          `\n結果 ${r.toString(8)}  ${kind === "d" ? "d" : "-"}${str((r >> 6) & 7)}${str((r >> 3) & 7)}${str(r & 7)}\n` +
          (U === 0o011 ? `引き算（${b.toString(8)} - ${U.toString(8).padStart(3, "0")}）だと ${(b - U).toString(8)} になって、実際の ${r.toString(8)} と合いません。ファイルは、そもそも x が付いていないので、外すものがないからです。umask は引き算ではなく、ビットを外す計算です。` : "（umask が 022 なら、引き算でも同じ数字になります。ですが、考え方はビットを外すです）");
      };
      $("[data-grid]").addEventListener("change", e => { const b = e.target.dataset.b; if (!b) return; const i = +b[0], j = +b[1]; m ^= VAL[j] << (6 - 3 * i); touched = true; draw(); });
      el.addEventListener("click", e => { const p = e.target.closest("[data-pre]"); if (p) { m = parseInt(p.dataset.pre, 8); touched = true; draw(); } });
      ST.wireSeg(el, "kind", v => { kind = v; draw(); });
      ST.wireSeg(el, "actor", v => { actor = v; draw(); });
      ST.wireSeg(el, "um", v => { um = parseInt(v, 8); umUsed = true; draw(); if (touched && umUsed) ST.markLab("lx-perm"); });
      draw();
    }
  });
})(window.ST);
