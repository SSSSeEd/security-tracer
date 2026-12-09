"use strict";
/* 暗号の「計算過程」を1ステップずつ数値つきで見せる部品とラボ。
   - ST.calc: 計算だけの関数（画面なし。tools/test.js で検算する）
   - ラボ "crypto-calc"（シーザー/XOR・RSA・AESのブロック処理）と "sha-steps"（SHA-256の1ブロックの中身）
   RSA・DH・シーザー・XORは「小さい数のおもちゃ」。AES と SHA-256 は本物の計算（AESはWeb Crypto、SHA-256は自前実装をWeb Cryptoで検算）。 */
(function (ST) {
  const esc = ST.esc;

  /* ================= 計算だけの関数 ================= */
  const calc = (ST.calc = {});
  const hx = (n, w) => (n >>> 0).toString(16).padStart(w || 8, "0");
  calc.gcd = (a, b) => (b ? calc.gcd(b, a % b) : a);

  /* 繰り返し二乗法（square-and-multiply）。b^e mod m を上位ビットから1ビットずつ。 */
  calc.modpowTrace = (b, e, m) => {
    const bitsStr = e.toString(2); let r = 1; const rows = [];
    for (const ch of bitsStr) {
      const sq = r * r % m; const bit = +ch; const mul = bit ? sq * b % m : null;
      r = bit ? mul : sq;
      rows.push({ bit, before: r === 0 ? 0 : null, sq, mul, r });
    }
    // before（2乗する前の値）を後から埋める
    let prev = 1; rows.forEach(x => { x.before = prev; prev = x.r; });
    return { bits: bitsStr, rows, result: r };
  };
  /* 拡張ユークリッドの互除法で d = e^-1 mod phi を求め、途中経過を返す。 */
  calc.inverseTrace = (e, phi) => {
    let or = phi, r = e, ot = 0, t = 1; const rows = [{ q: "", r: or, t: ot }, { q: "", r, t }];
    while (r !== 0) {
      const q = Math.floor(or / r);
      [or, r] = [r, or - q * r]; [ot, t] = [t, ot - q * t];
      rows.push({ q, r, t });
    }
    return { rows, gcd: or, d: ((ot % phi) + phi) % phi };
  };
  calc.primes = [11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53];
  calc.rsaKey = (p, q, e) => {
    const n = p * q, phi = (p - 1) * (q - 1), inv = calc.inverseTrace(e, phi);
    return { p, q, e, n, phi, d: inv.d, inv };
  };
  calc.caesar = (text, k) => Array.from(text).map(ch => {
    const c = ch.charCodeAt(0), base = c >= 65 && c <= 90 ? 65 : c >= 97 && c <= 122 ? 97 : 0;
    if (!base || ch.length !== 1) return { ch, idx: null, out: ch };
    const idx = c - base; return { ch, idx, to: (idx + k) % 26, out: String.fromCharCode(base + (idx + k) % 26) };
  });
  calc.xor = (data, key) => data.map((b, i) => b ^ key[i % key.length]);
  calc.bin = b => b.toString(2).padStart(8, "0");
  calc.pkcs7 = bytes => { const n = 16 - bytes.length % 16, out = Array.from(bytes); for (let i = 0; i < n; i++) out.push(n); return out; };

  /* SHA-256（FIPS 180-4）。定数は「素数の平方根・立方根の小数部の上位32ビット」から計算で作る。 */
  const primes64 = []; for (let n = 2; primes64.length < 64; n++) if (primes64.every(p => n % p)) primes64.push(n);
  const frac32 = x => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
  const K = primes64.map(p => frac32(Math.cbrt(p))), H0 = primes64.slice(0, 8).map(p => frac32(Math.sqrt(p)));
  calc.sha = { K, H0 };
  const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
  const S0 = x => (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0, S1 = x => (rotr(x, 17) ^ rotr(x, 19) ^ (x >>> 10)) >>> 0;
  const E0 = x => (rotr(x, 2) ^ rotr(x, 13) ^ rotr(x, 22)) >>> 0, E1 = x => (rotr(x, 6) ^ rotr(x, 11) ^ rotr(x, 25)) >>> 0;
  calc.sha.fn = { S0, S1, E0, E1, rotr };
  calc.sha256Trace = bytes => { // 55バイトまで（パディング後に1ブロックに収まる）
    if (bytes.length > 55) throw new Error("55バイトまで");
    const blk = new Uint8Array(64); blk.set(bytes); blk[bytes.length] = 0x80;
    const bitLen = bytes.length * 8; blk[62] = (bitLen >>> 8) & 255; blk[63] = bitLen & 255;
    const W = []; for (let i = 0; i < 16; i++) W[i] = ((blk[4 * i] << 24) | (blk[4 * i + 1] << 16) | (blk[4 * i + 2] << 8) | blk[4 * i + 3]) >>> 0;
    for (let t = 16; t < 64; t++) W[t] = (S1(W[t - 2]) + W[t - 7] + S0(W[t - 15]) + W[t - 16]) >>> 0;
    let s = H0.slice(); const rounds = [];
    for (let t = 0; t < 64; t++) {
      const [a, b, c, d, e, f, g, h] = s;
      const ch = ((e & f) ^ (~e & g)) >>> 0, maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const T1 = (h + E1(e) + ch + K[t] + W[t]) >>> 0, T2 = (E0(a) + maj) >>> 0;
      const next = [(T1 + T2) >>> 0, a, b, c, (d + T1) >>> 0, e, f, g];
      rounds.push({ t, before: s, ch, maj, T1, T2, after: next }); s = next;
    }
    const H = H0.map((x, i) => (x + s[i]) >>> 0);
    return { blk, W, rounds, H, digest: H.map(x => hx(x)).join("") };
  };

  /* ================= 表示の部品 ================= */
  const mono = "font-family:var(--f-mono);overflow-wrap:anywhere";
  /* 繰り返し二乗法の表。DH のラボからも使う。 */
  calc.modpowHtml = (b, e, m) => {
    const tr = calc.modpowTrace(b, e, m);
    return `<p class="cap">${e} を2進数にすると <b>${tr.bits}</b>。上のビットから順に「2乗して mod ${m}」し、ビットが1なら「${b}をかけて mod ${m}」します（繰り返し二乗法）。巨大な数を作らずに計算できます。</p>
      <div class="scroll-x"><table class="tbl"><thead><tr><th>ビット</th><th>2乗</th><th>${b}をかける</th><th>途中の値</th></tr></thead><tbody>
      <tr><td>—</td><td>—</td><td>—</td><td class="num">1</td></tr>
      ${tr.rows.map(x => `<tr><td class="num">${x.bit}</td><td class="num">${x.before}² mod ${m} = ${x.sq}</td><td class="num">${x.mul === null ? "—" : `${x.sq}×${b} mod ${m} = ${x.mul}`}</td><td class="num"><b>${x.r}</b></td></tr>`).join("")}
      </tbody></table></div>`;
  };

  const callout = t => `<p class="callout warn">${t}</p>`;
  const num = n => String(n);

  /* ================= ラボ1: シーザー/XOR・RSA・AESブロック ================= */
  ST.widget("crypto-calc", {
    title: "暗号の計算過程：1ステップずつ数で見る",
    group: "crypto", name: "暗号の計算過程", desc: "シーザー・XOR・RSA・AESのブロック処理を数値つきで", order: 4,
    mount(el) {
      el.innerHTML = `<div class="btns">${ST.segHtml("mode", [["xor", "シーザー/XOR"], ["rsa", "RSA"], ["aes", "AESブロック"], ["speed", "速さ比べ"]], "xor")}</div><div data-body></div>`;
      const body = el.querySelector("[data-body]");
      let alive = true;

      /* --- シーザー / XOR --- */
      const xorMode = () => {
        body.innerHTML = `${callout("昔の暗号と、いまの暗号の部品の「一番小さい形」です。どちらも<b>実際の通信には使えません</b>（シーザーは25通り試せば解け、短い鍵のXORも同様に破られます。出典なし（AI））。")}
          <div class="btns">${ST.segHtml("kind", [["caesar", "シーザー暗号"], ["xor", "XOR"]], "caesar")}</div><div data-k></div>`;
        const host = body.querySelector("[data-k]");
        const caesar = () => {
          host.innerHTML = `<label class="field">平文（英字）<input class="input" id="cc-t" value="HELLO" maxlength="16" autocomplete="off" spellcheck="false"></label>
            <label class="field">ずらす数 k = <b data-kv></b><input type="range" min="0" max="25" value="3" id="cc-k"></label><div data-o></div>`;
          const upd = () => {
            const k = +host.querySelector("#cc-k").value, rows = calc.caesar(host.querySelector("#cc-t").value, k);
            host.querySelector("[data-kv]").textContent = k;
            const dec = calc.caesar(rows.map(r => r.out).join(""), (26 - k) % 26).map(r => r.out).join("");
            host.querySelector("[data-o]").innerHTML = `<p class="cap">アルファベットに A=0, B=1, … Z=25 と番号を振り、<b>（番号 + k）を26で割った余り</b>の文字に置き換えます。</p>
              <div class="scroll-x"><table class="tbl"><thead><tr><th>文字</th><th>番号</th><th>+${k} mod 26</th><th>暗号</th></tr></thead><tbody>
              ${rows.map(r => r.idx === null ? `<tr><td class="num">${esc(r.ch)}</td><td colspan="3" class="cap">英字以外はそのまま</td></tr>` : `<tr><td class="num">${esc(r.ch)}</td><td class="num">${r.idx}</td><td class="num">${r.idx + k >= 26 ? `${r.idx}+${k}=${r.idx + k} → ${r.to}` : r.to}</td><td class="num"><b>${esc(r.out)}</b></td></tr>`).join("")}</tbody></table></div>
              <dl class="kv"><dt>暗号文</dt><dd style="color:var(--packet)">${esc(rows.map(r => r.out).join(""))}</dd><dt>復号（−${k}）</dt><dd style="color:var(--ok)">${esc(dec)}</dd></dl>
              <p class="cap">鍵は k の1つだけ（0〜25の26通り）。全部試せば解けるので、鍵の空間が小さすぎる暗号の例です。</p>`;
            ST.markLab("crypto-calc");
          };
          host.querySelectorAll("input").forEach(i => i.oninput = upd); upd();
        };
        const xor = () => {
          host.innerHTML = `<label class="field">平文（英数字）<input class="input" id="cx-t" value="Hi!" maxlength="6" autocomplete="off" spellcheck="false"></label>
            <label class="field">鍵（英数字）<input class="input" id="cx-k" value="K" maxlength="6" autocomplete="off" spellcheck="false"></label><div data-o></div>`;
          const upd = () => {
            const enc = new TextEncoder(), pt = Array.from(enc.encode(host.querySelector("#cx-t").value)), key = Array.from(enc.encode(host.querySelector("#cx-k").value));
            const o = host.querySelector("[data-o]");
            if (!pt.length || !key.length) { o.innerHTML = `<p class="cap">平文と鍵を入力してください。</p>`; return; }
            const ct = calc.xor(pt, key), back = calc.xor(ct, key);
            const row = (label, arr, cls) => `<tr><td>${label}</td>${arr.map(b => `<td class="num" ${cls ? `style="color:${cls}"` : ""}>${calc.bin(b)}</td>`).join("")}</tr>`;
            o.innerHTML = `<p class="cap">XOR（排他的論理和）は、ビットごとに「同じなら0、違うなら1」。鍵を平文に当てはめて、1バイトずつ計算します（鍵が短いときは繰り返し使います）。</p>
              <div class="scroll-x"><table class="tbl"><thead><tr><th></th>${pt.map((b, i) => `<th>${i + 1}バイト目<div class="date">${esc(String.fromCharCode(b))} = ${b}</div></th>`).join("")}</tr></thead><tbody>
              ${row("平文", pt)}${row("鍵", pt.map((_, i) => key[i % key.length]))}${row("XOR=暗号", ct, "var(--packet)")}${row("もう一度XOR", back, "var(--ok)")}</tbody></table></div>
              <dl class="kv"><dt>暗号文（16進）</dt><dd style="color:var(--packet)">${ct.map(b => hx(b, 2)).join(" ")}</dd><dt>鍵でもう一度XOR</dt><dd style="color:var(--ok)">${esc(new TextDecoder().decode(Uint8Array.from(back)))}</dd></dl>
              <p class="cap">同じ鍵でXORを2回かけると元に戻ります（A⊕K⊕K=A）。この性質が、AES-CTRなどの<b>ストリーム暗号</b>の土台です。鍵が短くて繰り返すと、パターンから破られます。毎回使い捨ての、平文と同じ長さの乱数を鍵にするワンタイムパッドだけは理論上破れません（出典なし（AI））。</p>`;
            ST.markLab("crypto-calc");
          };
          host.querySelectorAll("input").forEach(i => i.oninput = upd); upd();
        };
        ST.wireSeg(body, "kind", v => v === "xor" ? xor() : caesar());
        caesar();
      };

      /* --- RSA --- */
      const rsaMode = () => {
        const opt = (list, sel) => list.map(v => `<option value="${v}"${v === sel ? " selected" : ""}>${v}</option>`).join("");
        body.innerHTML = `${callout("<b>学習用のおもちゃの数</b>です。n=" + "数百程度なので、素因数分解は一瞬で解けます。実際のRSAは2048ビット以上（十進で600桁以上）の素数を使います。ここの計算は、RSAの<b>しくみの形</b>だけを見るためのものです。")}
          <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">
            <label class="field">素数 p<select class="input" id="r-p">${opt(calc.primes, 17)}</select></label>
            <label class="field">素数 q<select class="input" id="r-q">${opt(calc.primes, 23)}</select></label>
            <label class="field">公開指数 e<select class="input" id="r-e"></select></label></div>
          <div class="btns">${ST.segHtml("rsa", [["enc", "暗号化・復号"], ["sig", "署名・検証"]], "enc")}</div>
          <label class="field">メッセージの数 m = <b data-mv></b><input type="range" min="2" max="300" value="42" id="r-m"></label>
          <div data-o style="display:grid;gap:10px"></div>`;
        const P = body.querySelector("#r-p"), Q = body.querySelector("#r-q"), E = body.querySelector("#r-e"), M = body.querySelector("#r-m");
        let sub = "enc", tamper = 0;
        const upd = () => {
          let p = +P.value, q = +Q.value;
          const o = body.querySelector("[data-o]");
          if (p === q) { o.innerHTML = `<p class="cap">p と q は別の素数にしてください。</p>`; return; }
          const phi = (p - 1) * (q - 1), es = [3, 5, 7, 11, 13, 17, 19].filter(x => calc.gcd(x, phi) === 1);
          const cur = +E.value; E.innerHTML = opt(es, es.includes(cur) ? cur : es[0]);
          const k = calc.rsaKey(p, q, +E.value), n = k.n;
          M.max = n - 1; if (+M.value > n - 1) M.value = n - 1; const m = +M.value; body.querySelector("[data-mv]").textContent = m;
          const inv = k.inv;
          const step1 = `<div class="card" style="padding:12px"><div class="eyebrow">① 鍵を作る</div><dl class="kv">
            <dt>n = p×q</dt><dd>${p}×${q} = <b>${n}</b></dd><dt>φ = (p−1)(q−1)</dt><dd>${p - 1}×${q - 1} = <b>${k.phi}</b></dd>
            <dt>公開鍵（n, e）</dt><dd>(${n}, ${k.e})　※ e と φ の最大公約数は1</dd><dt>秘密鍵 d</dt><dd>e×d mod φ = 1 となる d = <b>${k.d}</b>（検算: ${k.e}×${k.d} = ${k.e * k.d} = ${Math.floor(k.e * k.d / k.phi)}×${k.phi} + ${(k.e * k.d) % k.phi}）</dd></dl>
            <p class="cap">d は拡張ユークリッドの互除法で求めます。φ と e の割り算を繰り返し、各行の t を追います。</p>
            <div class="scroll-x"><table class="tbl"><thead><tr><th>商 q</th><th>余り r</th><th>t</th></tr></thead><tbody>${inv.rows.map(x => `<tr><td class="num">${x.q}</td><td class="num">${x.r}</td><td class="num">${x.t}</td></tr>`).join("")}</tbody></table></div>
            <p class="cap">r が 1 になった行の t が ${inv.rows[inv.rows.length - 2].t}。負なら φ を足して正にした値が d = ${k.d} です。</p></div>`;
          if (sub === "enc") {
            const c = calc.modpowTrace(m, k.e, n).result, back = calc.modpowTrace(c, k.d, n).result;
            o.innerHTML = step1 + `<div class="card" style="padding:12px"><div class="eyebrow">② 公開鍵で暗号化：c = m^e mod n</div><p class="cap">c = ${m}^${k.e} mod ${n}</p>${calc.modpowHtml(m, k.e, n)}<div class="verdict good" style="margin-top:8px">暗号文 c = ${c}</div></div>
              <div class="card" style="padding:12px"><div class="eyebrow">③ 秘密鍵で復号：m = c^d mod n</div><p class="cap">m = ${c}^${k.d} mod ${n}</p>${calc.modpowHtml(c, k.d, n)}<div class="verdict ${back === m ? "good" : "bad"}" style="margin-top:8px">${back === m ? `復号結果 ${back} ＝ 元のメッセージ ${m}` : "一致しません"}</div></div>
              <p class="cap">RSAの安全性は「n から p と q を求める（素因数分解）のが難しい」ことに支えられています。出典：RFC 8017 §5.1.1（暗号化 c = m^e mod n）・§5.1.2（復号 m = c^d mod n）。実際の利用では、そのまま計算せず OAEP などのパディングを必ず併用します。</p>`;
          } else {
            const sg = calc.modpowTrace(m, k.d, n).result, shown = tamper ? (m % (n - 2)) + 1 === m ? m + 1 : (m % (n - 2)) + 1 : m, ver = calc.modpowTrace(sg, k.e, n).result;
            o.innerHTML = step1 + `<div class="card" style="padding:12px"><div class="eyebrow">② 秘密鍵で署名：s = m^d mod n</div><p class="cap">m は本来「文書のハッシュ値」にあたる数です（ここでは省略して m をそのまま署名）。</p>${calc.modpowHtml(m, k.d, n)}<div class="verdict good" style="margin-top:8px">署名 s = ${sg}</div></div>
              <div class="card" style="padding:12px"><div class="eyebrow">③ 公開鍵で検証：s^e mod n が受け取った m と一致するか</div>
              <div class="btns"><button class="btn small" type="button" data-t>${tamper ? "改ざんをやめる" : "文書を1つ書き換える"}</button></div>
              <p class="cap">受け取った m' = ${shown}${tamper ? "（改ざん）" : ""}</p>${calc.modpowHtml(sg, k.e, n)}
              <div class="verdict ${ver === shown ? "good" : "bad"}" style="margin-top:8px">${ver} ${ver === shown ? "＝" : "≠"} ${shown}：${ver === shown ? "検証成功" : "検証失敗（署名と文書が合わない）"}</div></div>
              <p class="cap">署名は「秘密鍵 d を持つ人にしか作れない s」を、公開鍵 e で確かめる仕組みです。暗号化とは d と e の使う向きが逆になっています。実際のRSA署名は、ハッシュ値にパディング（PSS等）を付けてから計算します。出典：RFC 8017。</p>`;
            const tb = o.querySelector("[data-t]"); if (tb) tb.onclick = () => { tamper = tamper ? 0 : 1; upd(); };
          }
          ST.markLab("crypto-calc");
        };
        [P, Q, E, M].forEach(x => x.oninput = x.onchange = upd);
        ST.wireSeg(body, "rsa", v => { sub = v; tamper = 0; upd(); });
        upd();
      };

      /* --- AES ブロック処理（本物のAESをWeb Cryptoで計算） --- */
      const aesMode = async () => {
        body.innerHTML = `<p class="cap">AES本体（暗号化の内側の10ラウンドなど）は1つの箱として扱い、<b>文章をどう16バイトずつに区切って箱に通すか</b>を見ます。計算は本物のAES-128（Web Crypto）です。</p>
          <div class="btns">${ST.segHtml("bm", [["ecb", "ECB（区切って別々に）"], ["cbc", "CBC（前の結果を混ぜる）"]], "ecb")}</div>
          <label class="field">平文（最大48バイト）<input class="input" id="a-t" value="ABCDEFGHIJKLMNOPABCDEFGHIJKLMNOP" maxlength="48" autocomplete="off" spellcheck="false"></label><div data-o></div>`;
        const key = await crypto.subtle.generateKey({ name: "AES-CBC", length: 128 }, true, ["encrypt"]);
        if (!alive) return;
        const keyHex = ST.hex(await crypto.subtle.exportKey("raw", key)), iv = crypto.getRandomValues(new Uint8Array(16));
        const box = async blk => new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: new Uint8Array(16) }, key, Uint8Array.from(blk))).slice(0, 16); // 0のIV＝入力をそのまま1ブロックAESに通す
        let mode = "ecb", run = 0;
        const bh = b => Array.from(b).map(x => hx(x, 2)).join("");
        const upd = async () => {
          const my = ++run, o = body.querySelector("[data-o]");
          const pt = new TextEncoder().encode(body.querySelector("#a-t").value);
          if (!pt.length) { o.innerHTML = `<p class="cap">平文を入力してください。</p>`; return; }
          const padded = calc.pkcs7(pt), blocks = []; for (let i = 0; i < padded.length; i += 16) blocks.push(padded.slice(i, i + 16));
          const rows = []; let prev = iv;
          for (const b of blocks) {
            const input = mode === "cbc" ? b.map((x, i) => x ^ prev[i]) : b, ct = await box(input);
            rows.push({ b, input, ct }); prev = ct;
          }
          if (my !== run || !alive) return;
          const cts = rows.map(r => bh(r.ct)), dup = cts.map((c, i) => cts.indexOf(c) !== i);
          o.innerHTML = `<dl class="kv"><dt>鍵（128ビット）</dt><dd>${keyHex}</dd>${mode === "cbc" ? `<dt>IV（最初の「前の結果」）</dt><dd>${bh(iv)}</dd>` : ""}</dl>
            <div class="card" style="padding:12px"><div class="eyebrow">① 16バイトずつに区切る</div><p class="cap">平文は ${pt.length} バイト。AESは16バイト単位なので、足りない分を<b>${16 - pt.length % 16}</b>バイト、値 0x${hx(16 - pt.length % 16, 2)} で埋めます（PKCS#7パディング）。ブロック数は <b>${blocks.length}</b>。</p></div>
            ${rows.map((r, i) => `<div class="card" style="padding:12px"><div class="eyebrow">② ブロック ${i + 1}</div><dl class="kv">
              <dt>平文ブロック</dt><dd style="${mono};font-size:11px">${bh(r.b)}</dd>
              ${mode === "cbc" ? `<dt>⊕ ${i ? "前の暗号ブロック" : "IV"}</dt><dd style="${mono};font-size:11px">${bh(i ? rows[i - 1].ct : iv)}</dd><dt>= AESへの入力</dt><dd style="${mono};font-size:11px">${bh(r.input)}</dd>` : `<dt>AESへの入力</dt><dd class="cap">平文ブロックそのまま</dd>`}
              <dt>AESの出力</dt><dd style="${mono};font-size:11px;color:${dup[i] ? "var(--attack)" : "var(--packet)"}">${cts[i]}${dup[i] ? " ← 前のブロックと同じ" : ""}</dd></dl></div>`).join("")}
            <div class="verdict ${mode === "ecb" && dup.some(Boolean) ? "bad" : "good"}">${mode === "ecb" ? (dup.some(Boolean) ? "同じ平文ブロックは、同じ暗号ブロックになりました<p>ECBは平文のパターンが暗号文に残ります（画像を暗号化しても輪郭が見える有名な例があります）。そのため通常は使いません。</p>" : "ECBでは、平文に同じ16バイトが並ぶと暗号ブロックも同じになります。上の文章を同じ16文字の繰り返しにして確かめてください。") : "同じ平文ブロックでも、前の暗号ブロックと混ぜるため、暗号ブロックは別々の値になりました<p>CBCは前の結果に依存するので、並列にできない・IVを予測不能にする必要がある、という注意点があります。いまの標準的な使い方は、AES-GCMのような認証付き暗号です。</p>"}</div>
            <p class="cap">出典：NIST SP 800-38A（ECB・CBCの定義）、FIPS 197（AES）。IVは毎回ランダムに作っています。</p>`;
          ST.markLab("crypto-calc");
        };
        body.querySelector("#a-t").oninput = upd;
        ST.wireSeg(body, "bm", v => { mode = v; upd(); });
        upd();
      };

      /* --- 速さ比べ：共通鍵(AES)と公開鍵(RSA)を、この端末で実測 --- */
      const speedMode = () => {
        body.innerHTML = `<p class="cap">同じ「文章を暗号化する」仕事でも、手順の量が大きく違います。この端末で<b>本物のAES-GCMとRSA-2048</b>を動かして比べます。</p>
          <div class="btns"><button class="btn primary" type="button" data-go>実測する</button></div><div data-o aria-live="polite"></div>`;
        const o = body.querySelector("[data-o]");
        body.querySelector("[data-go]").onclick = async ev => {
          ev.target.disabled = true; o.innerHTML = `<p class="cap">計測中…（RSAの鍵作りに数秒かかることがあります）</p>`;
          const buf = new Uint8Array(1 << 20); for (let i = 0; i < buf.length; i += 65536) crypto.getRandomValues(buf.subarray(i, i + 65536));
          const ak = await crypto.subtle.generateKey({ name: "AES-GCM", length: 128 }, false, ["encrypt"]), iv = new Uint8Array(12);
          let t0 = performance.now(); for (let i = 0; i < 4; i++) await crypto.subtle.encrypt({ name: "AES-GCM", iv }, ak, buf);
          const aesMBs = 4 / ((performance.now() - t0) / 1000);
          const rk = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, false, ["encrypt", "decrypt"]);
          if (!alive) return;
          const msg = buf.slice(0, 190), ct = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, rk.publicKey, msg), N = 20;
          t0 = performance.now(); for (let i = 0; i < N; i++) await crypto.subtle.decrypt({ name: "RSA-OAEP" }, rk.privateKey, ct);
          const rsaMBs = N * 190 / 1048576 / ((performance.now() - t0) / 1000);
          if (!alive) return;
          const f = x => x >= 10 ? Math.round(x) : x >= 1 ? x.toFixed(1) : x.toFixed(3);
          o.innerHTML = `<div class="card" style="padding:12px"><div class="eyebrow">この端末での実測（1秒に処理できる量）</div><dl class="kv">
            <dt>AES-128-GCMで暗号化</dt><dd style="color:var(--ok)">約 ${f(aesMBs)} MB/秒</dd>
            <dt>RSA-2048で復号（秘密鍵）</dt><dd style="color:var(--attack)">約 ${f(rsaMBs)} MB/秒（1回に最大190バイト）</dd></dl>
            <div class="verdict good" style="margin-top:8px">AESは、RSAの復号の約 ${f(aesMBs / rsaMBs)} 倍の量を処理できました</div></div>
            <div class="card" style="padding:12px"><div class="eyebrow">手順の量で比べる（概算）</div><div class="scroll-x"><table class="tbl"><thead><tr><th></th><th>AES-128</th><th>RSA-2048 復号</th></tr></thead><tbody>
              <tr><td>1回で扱う量</td><td class="num">16バイト</td><td class="num">最大190バイト</td></tr>
              <tr><td>中心の計算</td><td class="num">10ラウンド（バイト置換・並べ替え・混ぜる・鍵をXOR）</td><td class="num">2048ビットの数を約2000回2乗し、約1000回かける（上の「RSA」タブの表の巨大版）</td></tr></tbody></table></div>
              <p class="cap">AESのラウンド数は FIPS 197 の定義です。RSAの回数は、繰り返し二乗法（RFC 8017 の c^d mod n の計算）をビット数に当てはめた概算で、出典なし（AI）です。実際のライブラリはさらに高速化の工夫を入れています。</p></div>
            <p class="cap">だからTLSなどでは、遅い公開鍵暗号（や鍵交換）は<b>最初に共通鍵を共有するときだけ</b>使い、データ本体は速い共通鍵暗号で運びます。数値は端末や条件で大きく変わります。比べるのは「桁の違い」です。</p>`;
          ev.target.disabled = false; ST.markLab("crypto-calc");
        };
      };

      ST.wireSeg(el, "mode", v => { alive = false; alive = true; ({ xor: xorMode, rsa: rsaMode, aes: aesMode, speed: speedMode })[v](); });
      xorMode();
      return () => { alive = false; };
    }
  });

  /* ================= ラボ2: SHA-256 の1ブロックの中身 ================= */
  ST.widget("sha-steps", {
    title: "SHA-256の中身：1ブロックを64ラウンドで混ぜる",
    group: "crypto", name: "SHA-256の中身", desc: "パディング・スケジュール・64ラウンドを数値で追う", order: 5,
    mount(el) {
      el.innerHTML = `<p class="cap">短い文章（55バイトまで）は、SHA-256では1つの64バイトのブロックに収まります。その中身の計算を、実際の値で追います。最後にブラウザ本物のSHA-256と一致するか検算します。</p>
        <label class="field">入力（英数字・最大20文字）<input class="input" id="sh-t" value="abc" maxlength="20" autocomplete="off" spellcheck="false"></label>
        <label class="field">見るラウンド t = <b data-tv></b><input type="range" min="0" max="63" value="0" id="sh-r"></label><div data-o style="display:grid;gap:10px"></div>`;
      const T = el.querySelector("#sh-t"), R = el.querySelector("#sh-r"), o = el.querySelector("[data-o]");
      const w = x => `<span style="${mono};font-size:11px">${hx(x)}</span>`;
      let run = 0;
      const upd = async () => {
        const my = ++run, bytes = new TextEncoder().encode(T.value), t = +R.value;
        el.querySelector("[data-tv]").textContent = t;
        if (!bytes.length) { o.innerHTML = `<p class="cap">入力してください。</p>`; return; }
        const tr = calc.sha256Trace(bytes), r = tr.rounds[t], names = "abcdefgh";
        const real = ST.hex(await crypto.subtle.digest("SHA-256", bytes)); if (my !== run) return;
        const bl = Array.from(tr.blk).map(x => hx(x, 2));
        const part = bytes.length * 2;
        const hexLine = bl.map((x, i) => `<span style="${i < bytes.length ? "color:var(--packet)" : i === bytes.length ? "color:var(--attack)" : i >= 62 ? "color:var(--info)" : ""}">${x}</span>`).join("");
        const sch = t >= 16 ? `<dl class="kv"><dt>W[${t}]</dt><dd>σ1(W[${t - 2}]) + W[${t - 7}] + σ0(W[${t - 15}]) + W[${t - 16}]<br>= ${w(S1(tr.W[t - 2]))} + ${w(tr.W[t - 7])} + ${w(S0(tr.W[t - 15]))} + ${w(tr.W[t - 16])}<br>= ${w(tr.W[t])}（32ビットで丸める）</dd></dl>` : `<p class="cap">t が 0〜15 のときの W[t] は、パディング済みブロックの t 番目の32ビット語そのものです。t を16以上にすると、次の語を作る計算が出ます。</p>`;
        o.innerHTML = `<div class="card" style="padding:12px"><div class="eyebrow">① パディング：64バイトのブロックにする</div>
            <p class="cap">入力 ${bytes.length} バイト（<span style="color:var(--packet)">青</span>）の後ろに 0x80（<span style="color:var(--attack)">赤</span>）、0 を並べて、最後の8バイトに<b>入力のビット数 ${bytes.length * 8}</b>（<span style="color:var(--info)">水色</span>）を置きます。</p>
            <div class="hexbox" style="font-size:10px;overflow-wrap:anywhere">${hexLine}</div></div>
          <div class="card" style="padding:12px"><div class="eyebrow">② メッセージスケジュール：64語に伸ばす</div>
            <p class="cap">ブロックを4バイトずつの16語 W[0]〜W[15] に分け、W[16]〜W[63] は前の語を回転・シフトして混ぜて作ります。</p>
            <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:2px 8px">${tr.W.slice(0, 16).map((x, i) => `<div class="cap" ${i === t ? 'style="color:var(--packet)"' : ""}>W[${i}] ${w(x)}</div>`).join("")}</div>${sch}</div>
          <div class="card" style="padding:12px"><div class="eyebrow">③ ラウンド ${t}：状態 a〜h を更新</div>
            <dl class="kv"><dt>W[${t}]</dt><dd>${w(tr.W[t])}</dd><dt>定数 K[${t}]</dt><dd>${w(K[t])}<span class="cap">（素数${primes64[t]}の立方根の小数部）</span></dd>
            <dt>Ch(e,f,g)</dt><dd>${w(r.ch)}</dd><dt>Maj(a,b,c)</dt><dd>${w(r.maj)}</dd>
            <dt>T1</dt><dd>h + Σ1(e) + Ch + K + W = ${w(r.T1)}</dd><dt>T2</dt><dd>Σ0(a) + Maj = ${w(r.T2)}</dd></dl>
            <div class="scroll-x"><table class="tbl"><thead><tr><th></th>${names.split("").map(n => `<th>${n}</th>`).join("")}</tr></thead><tbody>
              <tr><td>前</td>${r.before.map(x => `<td class="num" style="font-size:10px">${hx(x)}</td>`).join("")}</tr>
              <tr><td>後</td>${r.after.map(x => `<td class="num" style="font-size:10px">${hx(x)}</td>`).join("")}</tr></tbody></table></div>
            <p class="cap">後の a = T1 + T2、後の e = d + T1。他は1つ右へずれるだけです。これを64回繰り返します。</p></div>
          <div class="card" style="padding:12px"><div class="eyebrow">④ 最後：初期値に足し合わせて出力</div>
            <p class="cap">64ラウンド後の a〜h を、初期値 H0〜H7（素数の平方根の小数部）に足して並べたものがSHA-256の値です。</p>
            <div class="hexbox" style="overflow-wrap:anywhere">${tr.digest}</div>
            <div class="verdict ${tr.digest === real ? "good" : "bad"}" style="margin-top:8px">${tr.digest === real ? "ブラウザ本物のSHA-256と一致しました" : "一致しません（実装の誤り）"}</div></div>
          <p class="cap">出典：FIPS 180-4 §4.1.2（関数）・§4.2.2（定数）・§5.1.1（パディング）・§6.2.2（計算）。画面には1ブロックぶんだけを載せています。長い入力は、ブロックごとに前の結果を引き継いで同じ計算を繰り返します。</p>`;
        ST.markLab("sha-steps");
      };
      const { S0, S1 } = calc.sha.fn, K = calc.sha.K;
      T.oninput = R.oninput = upd; upd();
    }
  });
})(window.ST);
