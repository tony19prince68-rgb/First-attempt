// Render carousel.html to JPGs: instagram/slide-N.jpg (1080x1350) and tiktok/slide-N.jpg (1080x1920).
// Usage (from this folder or anywhere): node render.js
// Also checks that no text sits outside the safe zones and that fonts loaded.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(dir, 'carousel.html'));
  await page.evaluate(() => document.fonts.ready);

  const fontCheck = await page.evaluate(() => ({
    inter: document.fonts.check('800 80px "Inter Display"'),
    emoji: document.fonts.check('32px "Noto Color Emoji"'),
  }));
  console.log('fonts available:', fontCheck);

  const problems = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.slide').forEach(s => {
      const fmt = s.dataset.fmt, n = s.dataset.n;
      const sb = s.getBoundingClientRect();
      const safe = fmt === 'ig'
        ? { l: 100, r: 1080 - 100, t: 90, b: 1350 - 60 }
        : { l: 90, r: 1080 - 120, t: 150, b: 1920 * 0.8 };
      // walk text nodes and measure their real boxes
      const walker = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim()) continue;
        const r = document.createRange(); r.selectNodeContents(node);
        for (const box of r.getClientRects()) {
          const x1 = box.left - sb.left, x2 = box.right - sb.left, y1 = box.top - sb.top, y2 = box.bottom - sb.top;
          if (x1 < safe.l || x2 > safe.r || y1 < safe.t || y2 > safe.b)
            out.push(`${fmt} ${n}: "${node.textContent.trim().slice(0, 30)}" at x ${x1.toFixed(0)}-${x2.toFixed(0)}, y ${y1.toFixed(0)}-${y2.toFixed(0)}`);
        }
      }
      const st = s.querySelector('.stage');
      if (st.scrollHeight > st.clientHeight + 1) out.push(`${fmt} ${n}: stage overflows by ${st.scrollHeight - st.clientHeight}px`);
    });
    return out;
  });
  console.log(problems.length ? 'SAFE-ZONE PROBLEMS:\n' + problems.join('\n') : 'safe zones: ok');

  for (const [fmt, folder] of [['ig', 'instagram'], ['tt', 'tiktok']]) {
    fs.mkdirSync(path.join(dir, folder), { recursive: true });
    const slides = await page.$$(`.slide[data-fmt="${fmt}"]`);
    for (const el of slides) {
      const n = await el.getAttribute('data-n');
      const file = path.join(dir, folder, `slide-${n}.jpg`);
      await el.screenshot({ path: file, type: 'jpeg', quality: 92 });
      console.log('wrote', path.relative(dir, file));
    }
  }
  await browser.close();
})();
