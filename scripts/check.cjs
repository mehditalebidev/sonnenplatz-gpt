// Run against a local or deployed site: node scripts/check.cjs http://localhost:8765
const { chromium } = require('playwright'); // npm install --no-save playwright
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(process.argv[2] || 'http://localhost:8765');
      await page.locator('.garden').first().waitFor();
      assert.equal(await page.locator('.garden').count(), 6);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      assert.equal(await page.evaluate(() => shadowed([0, 0], { alt: Math.PI / 4, az: Math.PI / 2 }, [{ points: [[10, -5], [20, -5], [20, 5], [10, 5]], height: 15, box: [10, -5, 20, 5] }])), true);
      assert.equal(await page.evaluate(() => shadowed([30, 0], { alt: Math.PI / 4, az: Math.PI / 2 }, [{ points: [[10, -5], [20, -5], [20, 5], [10, 5]], height: 15, box: [10, -5, 20, 5] }])), false);
      await page.locator('.garden').nth(2).click();
      assert.match(await page.locator('#map-title').textContent(), /Augustiner/);
      await page.locator('#time').evaluate(el => { el.value = 900; el.dispatchEvent(new Event('input', { bubbles: true })); });
      assert.equal(await page.locator('#time-label').textContent(), '15:00');
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('Desktop, mobile, selection, timeline and shadow geometry OK');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
