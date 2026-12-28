"use strict";
/* 模擬テスト（#exam）。範囲（コース）と問題数を選んで通して解き、最後にまとめて採点する。
   既存のクイズ（#quiz）との違い: 途中で正解を出さない・範囲を選べる・配点と点数がある。
   問題は js/data/exam.js。解いている途中の状態はこのタブの中だけに持ち、記録には残さない。 */
(function (ST) {
  const esc = ST.esc, md = ST.md;
  const PT = { 1: 1, 2: 1.5 }; // 応用は基本の1.5倍。合計が100点になるように換算する。
  const SIZES = [10, 20];

  /* 問題の一覧（本文のレッスンの順）。 */
  const pool = () => ST.COURSES.flatMap(c => c.lessons.flatMap(l => (ST.EXAM[l.id] || []).map(([lv, q, a, quote, w]) => ({ lv, q, a, quote, w, lesson: l.id, course: c.id }))));

  /* 答え合わせに出す根拠。問題データの抜き出しを含む「文まるごと」を本文から取り出す。 */
  const flat = s => String(s).replace(/\*\*|`/g, "").replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (m, id, label) => label || (ST.TERM[id] ? ST.TERM[id].name : id));
  ST.examEvidence = x => {
    if (x.w) return { text: flat(x.quote), ai: false };
    const key = flat(x.quote);
    for (const b of ST.LESSON[x.lesson].blocks) {
      for (const raw of [b.p, b.h, b.callout, ...(b.list || []), ...(b.key || [])].filter(Boolean)) {
        const s = flat(raw), at = s.indexOf(key); if (at < 0) continue;
        let pos = 0;
        const hit = s.split(/(?<=。)/).filter(part => { const from = pos; pos += part.length; return pos > at && from < at + key.length; });
        return { text: hit.join(""), ai: s.includes("出典なし(AI)") };
      }
    }
    return { text: key, ai: false };
  };

  /* 範囲の中から n 問。基本と応用を半分ずつ、できるだけ違うレッスンから選ぶ。 */
  ST.buildExam = (courses, n) => {
    const all = pool().filter(x => courses.includes(x.course));
    const spread = list => {
      const by = {}; ST.shuffle(list).forEach(x => (by[x.lesson] = by[x.lesson] || []).push(x));
      const groups = ST.shuffle(Object.values(by)), out = [];
      for (let i = 0; out.length < list.length; i++) groups.forEach(g => g[i] && out.push(g[i]));
      return out;
    };
    const basic = spread(all.filter(x => x.lv === 1)), adv = spread(all.filter(x => x.lv === 2));
    const total = Math.min(n, all.length);
    let nb = Math.min(basic.length, Math.ceil(total / 2));
    const na = Math.min(adv.length, total - nb);
    nb = Math.min(basic.length, total - na);
    return [...basic.slice(0, nb), ...adv.slice(0, na)].map(x => ({ ...x, order: ST.shuffle(x.a.map((_, i) => i)) }));
  };

  /* 採点。answers[i] は選んだ番号（0 が正解）。未回答は null。 */
  ST.scoreExam = (items, answers) => {
    const max = items.reduce((s, x) => s + PT[x.lv], 0) || 1;
    const points = items.map(x => Math.round(PT[x.lv] / max * 1000) / 10);
    const got = items.reduce((s, x, i) => s + (answers[i] === 0 ? PT[x.lv] : 0), 0);
    return { score: Math.round(got / max * 100), points, correct: items.filter((x, i) => answers[i] === 0).length };
  };

  let state = { courses: null, size: 10, items: null, answers: [], i: 0, done: false, confirming: false };

  ST.view("exam", v => {
    if (!state.courses) state.courses = [];
    const draw = () => { !state.items ? setup() : state.done ? result() : question(); };
    const go = () => { draw(); window.scrollTo(0, 0); };
    const head = (title, lead) => `<a href="#quiz" style="font-size:14px">‹ クイズ</a><div class="page-h"><div class="eyebrow">Exam</div><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div>`;

    const setup = () => {
      const all = pool(), n = all.filter(x => state.courses.includes(x.course)).length;
      v.innerHTML = `${head("模擬テスト", "範囲を選んで通して解きます。正解は最後にまとめて出ます。出題は「学ぶ」の本文とラボに書いてある内容だけです。")}
        <div class="card"><div class="section-h"><h2>出題範囲</h2><span class="cap">${state.courses.length}コース · ${n}問から出題</span></div>
          <div class="ex-tools"><button class="btn" type="button" data-all>全部選ぶ</button><button class="btn" type="button" data-read>読んだ範囲</button><button class="btn" type="button" data-none>すべて外す</button></div>
          <div class="ex-range">${ST.COURSES.map(c => `<button type="button" data-c="${c.id}" aria-pressed="${state.courses.includes(c.id)}" style="--cc:${c.color}"><span class="box" aria-hidden="true"></span><span class="t">${esc(c.title)}</span><span class="cap">${all.filter(x => x.course === c.id).length}問</span></button>`).join("")}</div>
        </div>
        <div class="card"><div class="section-h"><h2>問題数</h2></div>
          <div class="pills" role="group" aria-label="問題数">${SIZES.map(s => `<button type="button" data-n="${s}" aria-pressed="${s === state.size}">${s}問</button>`).join("")}</div>
          <p class="cap">基本と応用を半分ずつ。応用は配点が高めで、合計100点です。</p>
          <button class="btn primary big" type="button" data-start ${n ? "" : "disabled"}>${n ? `テストを始める（${Math.min(state.size, n)}問）` : "範囲を選んでください"}</button></div>`;
      ST.$$("[data-c]", v).forEach(b => b.onclick = () => { const c = b.dataset.c, i = state.courses.indexOf(c); i < 0 ? state.courses.push(c) : state.courses.splice(i, 1); setup(); });
      v.querySelector("[data-all]").onclick = () => { state.courses = ST.COURSES.map(c => c.id); setup(); };
      v.querySelector("[data-none]").onclick = () => { state.courses = []; setup(); };
      const read = ST.COURSES.filter(c => c.lessons.some(l => ST.P.lessons[l.id])).map(c => c.id);
      const rb = v.querySelector("[data-read]"); rb.disabled = !read.length; rb.onclick = () => { state.courses = read; setup(); };
      ST.$$("[data-n]", v).forEach(b => b.onclick = () => { state.size = +b.dataset.n; setup(); });
      v.querySelector("[data-start]").onclick = () => { state.items = ST.buildExam(state.courses, state.size); state.answers = state.items.map(() => null); state.i = 0; state.done = false; state.confirming = false; go(); };
    };

    const question = () => {
      const it = state.items[state.i], n = state.items.length, pts = ST.scoreExam(state.items, state.answers).points;
      const left = state.answers.filter(a => a === null).length;
      v.innerHTML = `${head("テスト中", "")}
        <div class="card reading" style="width:100%">
          <div class="q-meta"><span class="date">問${state.i + 1} / ${n}</span><span><span class="chip">${it.lv === 1 ? "基本" : "応用"}</span> <span class="chip">${pts[state.i]}点</span></span></div>
          <p class="q-text">${md(it.q)}</p>
          <div class="q-opts">${it.order.map(i => `<button type="button" data-i="${i}" aria-pressed="${state.answers[state.i] === i}">${md(it.a[i])}</button>`).join("")}</div>
          <div class="ex-move"><button class="btn" type="button" data-prev ${state.i ? "" : "disabled"}>‹ 前へ</button><button class="btn" type="button" data-next ${state.i + 1 < n ? "" : "disabled"}>次へ ›</button></div>
        </div>
        <div class="card"><div class="section-h"><h2>解答欄</h2><span class="cap">未回答 ${left}問</span></div>
          <div class="ex-sheet">${state.items.map((_, i) => `<button type="button" data-q="${i}" class="${state.answers[i] === null ? "" : "filled"}" ${i === state.i ? 'aria-current="true"' : ""} aria-label="問${i + 1}${state.answers[i] === null ? " 未回答" : " 回答済み"}">${i + 1}</button>`).join("")}</div>
          ${state.confirming ? `<p role="alert" style="margin:12px 0 8px">未回答が${left}問あります。このまま提出すると0点になります。</p><div class="ex-move"><button class="btn" type="button" data-cancel>戻って解く</button><button class="btn primary" type="button" data-force>このまま提出</button></div>`
            : `<button class="btn primary big" type="button" data-submit style="margin-top:12px">提出して採点する</button>`}
          <button class="ex-quit" type="button" data-quit>テストをやめる</button></div>`;
      ST.$$("[data-i]", v).forEach(b => b.onclick = () => {
        state.answers[state.i] = +b.dataset.i; state.confirming = false;
        ST.$$("[data-i]", v).forEach(x => x.setAttribute("aria-pressed", x === b));
        v.querySelector(`[data-q="${state.i}"]`).classList.add("filled");
        v.querySelector(".ex-sheet").parentNode.querySelector(".section-h .cap").textContent = `未回答 ${state.answers.filter(a => a === null).length}問`;
      });
      const on = (s, f) => { const b = v.querySelector(s); if (b) b.onclick = f; };
      on("[data-prev]", () => { state.i--; draw(); });
      on("[data-next]", () => { state.i++; draw(); });
      ST.$$("[data-q]", v).forEach(b => b.onclick = () => { state.i = +b.dataset.q; go(); });
      const submit = () => { state.done = true; ST.touchStreak(); ST.save(); go(); };
      on("[data-submit]", () => { if (state.answers.includes(null)) { state.confirming = true; draw(); } else submit(); });
      on("[data-force]", submit);
      on("[data-cancel]", () => { state.confirming = false; state.i = state.answers.indexOf(null); go(); });
      on("[data-quit]", () => { state.items = null; go(); });
    };

    const lessonLabs = id => [...new Set(ST.LESSON[id].blocks.map(b => b.w).filter(w => w && ST.LAB[w]))];
    const result = () => {
      const r = ST.scoreExam(state.items, state.answers);
      const by = {};
      state.items.forEach((x, i) => { const s = by[x.lesson] || (by[x.lesson] = { ok: 0, n: 0 }); s.n++; if (state.answers[i] === 0) s.ok++; });
      const weak = Object.keys(by).filter(id => by[id].ok < by[id].n).sort((a, b) => by[a].ok / by[a].n - by[b].ok / by[b].n);
      const courses = ST.COURSES.filter(c => state.items.some(x => x.course === c.id)).map(c => {
        const ids = state.items.map((x, i) => x.course === c.id ? i : -1).filter(i => i >= 0);
        return { c, n: ids.length, ok: ids.filter(i => state.answers[i] === 0).length };
      });
      v.innerHTML = `${head("採点結果", "")}
        <div class="card"><div class="stat ex-score" style="border:0;padding:0"><b>${r.score}<span> 点</span></b><span>${state.items.length}問中 ${r.correct}問正解</span></div>
          ${courses.map(x => `<div class="ex-bar" style="--cc:${x.c.color}"><span>${esc(x.c.title)}</span><span class="cap">${x.ok}/${x.n}</span><i><b style="width:${x.ok / x.n * 100}%"></b></i></div>`).join("")}</div>
        <div class="card"><div class="section-h"><h2>苦手だったところ</h2></div>${weak.length ? `<div class="list">${weak.map(id => `<div class="row"><div class="body"><a class="t" href="#l-${id}">${esc(ST.LESSON[id].title)}</a><div class="s">${by[id].n - by[id].ok}問まちがい${lessonLabs(id).length ? " · ラボ: " + lessonLabs(id).map(w => `<a href="#lab-${w}">${esc(ST.LAB[w].n)}</a>`).join("・") : ""}</div></div></div>`).join("")}</div>` : `<p>全問正解です。</p>`}</div>
        <div class="card"><div class="section-h"><h2>答え合わせ</h2></div>
          ${state.items.map((x, i) => { const ok = state.answers[i] === 0, a = state.answers[i]; return `<details class="ex-review" ${ok ? "" : "open"}><summary><span class="chip ${ok ? "ok" : "attack"}">${ok ? "○" : "×"}</span> <span>問${i + 1} ${md(x.q)}</span></summary>
            <p class="cap">${x.lv === 1 ? "基本" : "応用"} · ${ok ? r.points[i] : 0} / ${r.points[i]}点</p>
            ${ok ? "" : `<p>あなたの答え：${a === null ? "未回答" : md(x.a[a])}</p>`}<p>正解：<strong>${md(x.a[0])}</strong></p>
            <blockquote>${esc(ST.examEvidence(x).text)}</blockquote>
            <p class="cap">${x.w ? "根拠はラボの説明文です。" : ST.examEvidence(x).ai ? "根拠は本文の「出典なし(AI)」の箇所です。授業などで確かめてください。" : "根拠は本文の一文です。"}<a href="#l-${x.lesson}">レッスン「${esc(ST.LESSON[x.lesson].title)}」で確認する</a></p></details>`; }).join("")}</div>
        <div class="ex-move"><button class="btn primary" type="button" data-again>同じ範囲でもう一度</button><button class="btn" type="button" data-back>範囲を選び直す</button></div>`;
      v.querySelector("[data-again]").onclick = () => { state.items = ST.buildExam(state.courses, state.size); state.answers = state.items.map(() => null); state.i = 0; state.done = false; state.confirming = false; go(); };
      v.querySelector("[data-back]").onclick = () => { state.items = null; go(); };
    };
    draw();
  });
  ST.route("exam", "exam", "quiz");
})(window.ST);
