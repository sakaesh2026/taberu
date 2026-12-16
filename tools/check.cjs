// taberu-junban.html の かんたんな じどう チェック（PR のたびに GitHub Actions で うごく）
//  1) JSON（food-catalog / photo-themes / feedback-config）が こわれていないか
//  2) JavaScript の 書きまちがい（構文エラー）が ないか
//  3) ブラウザもどき（jsdom）で ひらいて、はじめの がめんと せんせいの せってい が でるか
// つかいかた:  npm install  →  node tools/check.cjs
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const FILE = path.join(__dirname, "..", "taberu-junban.html");
const html = fs.readFileSync(FILE, "utf8");
let failed = 0;
const ok = (m) => console.log("✓ " + m);
const ng = (m) => { console.log("✗ " + m); failed++; };

const mb = Buffer.byteLength(html) / 1024 / 1024;
mb < 4 ? ok(`ファイルの おおきさ ${mb.toFixed(2)} MB`) : ng(`ファイルが おおきすぎます ${mb.toFixed(2)} MB`);

for (const id of ["food-catalog", "photo-themes", "feedback-config"]) {
  const m = html.match(new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`));
  if (!m) { ng(`${id} が みつかりません`); continue; }
  try { JSON.parse(m[1]); ok(`${id} の JSON`); } catch (e) { ng(`${id} の JSON が こわれています: ${e.message}`); }
}
const cat = JSON.parse((html.match(/<script id="food-catalog" type="application\/json">([\s\S]*?)<\/script>/) || [, '{"foods":[]}'])[1]);
const ids = cat.foods.map((f) => f.id);
new Set(ids).size === ids.length ? ok(`たべもの ${ids.length}こ（id の かぶり なし）`) : ng("たべもの の id が かぶっています");

const scripts = [...html.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)].map((m) => m[1]);
scripts.forEach((s, i) => {
  try { new vm.Script(s, { filename: `script${i + 1}.js` }); ok(`JavaScript ${i + 1} の 構文`); }
  catch (e) { ng(`JavaScript ${i + 1} に 構文エラー: ${e.message}`); }
});

(async () => {
  const { JSDOM, VirtualConsole } = require("jsdom");
  require("fake-indexeddb/auto");
  const errs = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errs.push(String(e.message || e)));
  vc.on("error", (...a) => errs.push(a.map(String).join(" ")));
  const dom = new JSDOM(html, {
    runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc,
    url: "https://example.github.io/taberu/taberu-junban.html",
    beforeParse(w) {
      w.indexedDB = indexedDB; w.IDBKeyRange = IDBKeyRange;
      w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.fetch = async () => ({ ok: false, json: async () => ({}) });
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.scrollTo = () => {};
    },
  });
  const w = dom.window, d = w.document;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(1500);
  const text = () => d.getElementById("app").textContent;
  text().includes("いただきます") ? ok("はじめの がめんが でる") : ng("はじめの がめんが でません");
  const gear = d.querySelector(".gear");
  if (gear) {
    gear.dispatchEvent(new w.Event("pointerdown", { bubbles: true }));
    await sleep(1400);
    gear.dispatchEvent(new w.Event("pointerup", { bubbles: true }));
    await sleep(300);
  }
  const sheet = d.querySelector(".sheet");
  sheet ? ok("せんせいの せってい が ひらく") : ng("せんせいの せってい が ひらきません");
  if (sheet) {
    for (const tab of [...d.querySelectorAll(".tab")]) {
      tab.click(); await sleep(150);
      d.querySelector(".sheet-body") && d.querySelector(".sheet-body").textContent.length > 20
        ? ok(`タブ「${tab.textContent}」`) : ng(`タブ「${tab.textContent}」が からっぽ`);
    }
  }
  typeof w.openFeedback === "function" ? ok("ご意見フォーム") : ng("ご意見フォームが ありません");
  errs.length ? ng("エラー: " + errs.slice(0, 5).join(" / ")) : ok("エラー なし");
  console.log(failed ? `\n${failed}こ もんだいが あります` : "\nぜんぶ OK");
  process.exit(failed ? 1 : 0);
})();
