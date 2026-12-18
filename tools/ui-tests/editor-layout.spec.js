// The layout editor's B layout: a page heading above a horizontal page strip, then a two-column builder with the
// canvas on the left and one right-hand rail whose tabs switch between the inspector and the widget library.
const { test, expect } = require('@playwright/test');

const clock = (i, x, y) => ({ id: 'w' + i, type: 'clock', x, y, w: 3, h: 2, options: {} });
const pages = (n, widgets = []) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, title: 'Page ' + (i + 1), icon: '📄', widgets: i === 0 ? widgets : [] }));

async function open(page, { n = 3, widgets = [clock(0, 0, 0)], width = 1366, height = 768, language = 'en' } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto('/panel/style.css');
  await page.evaluate(({ pages, language }) => {
    localStorage.clear();
    localStorage.setItem('pb-editor-screen', 'phone');
    localStorage.setItem('pb-demo-config', JSON.stringify({ display: { language, theme: 'default', idleReturnSec: 0 }, pages }));
  }, { pages: pages(n, widgets), language });
  await page.goto('/settings/#pages');
  await expect(page.locator('#canvas .wb').first()).toBeVisible();
  await expect(page.locator('#palette .pal, #palette .pal-cat').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
}

const box = (page, selector) => page.evaluate((selector) => {
  const r = document.querySelector(selector).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
}, selector);

test('at 1366 x 768 the canvas and the widget search are both on the first screen', async ({ page }) => {
  await open(page);
  const canvas = await box(page, '#canvas'), search = await box(page, '#palSearch'), head = await box(page, '#peHead');
  expect(canvas.bottom).toBeLessThanOrEqual(768);
  expect(search.bottom).toBeLessThanOrEqual(768);
  // the head is one row, not the 250 px card with 40 controls it was
  expect(head.height).toBeLessThan(100);
});

test('the page heading carries the page actions, and the canvas sits left of the single tabbed rail', async ({ page }) => {
  await open(page);
  const [canvas, rail, tabs, head, actions] = [await box(page, '#canvas'), await box(page, '#peRest'), await box(page, '#pageTabs'), await box(page, '#peHead'), await box(page, '#pageActions')];
  // chips run left to right; Export/Import/New page moved up into the page heading
  const chips = await page.evaluate(() => {
    const [first, second] = [...document.querySelectorAll('#pageTabs .ptab')].slice(0, 2).map((e) => e.getBoundingClientRect());
    return { firstTop: first.top, firstRight: first.right, secondTop: second.top, secondLeft: second.left };
  });
  expect(Math.abs(chips.firstTop - chips.secondTop)).toBeLessThan(2);
  expect(chips.secondLeft).toBeGreaterThanOrEqual(chips.firstRight - 1);
  await expect(page.locator('#pageActions button')).toHaveCount(3);
  await expect(page.locator('#pageTabs .page-strip-actions')).toHaveCount(0);
  expect(actions.bottom).toBeLessThanOrEqual(tabs.top + 1);
  // builder: the page head sits above the canvas; the canvas column is left of the single tabbed rail
  expect(head.top).toBeGreaterThanOrEqual(tabs.bottom - 1);
  expect(canvas.top).toBeGreaterThanOrEqual(head.bottom - 1);
  expect(rail.left).toBeGreaterThanOrEqual(canvas.right + 1);
  await expect(page.locator('#rail-tab-library')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#palCard')).toBeVisible();
  await expect(page.locator('#inspector')).toBeHidden();
  await page.locator('#rail-tab-inspector').click();
  await expect(page.locator('#rail-tab-inspector')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#inspector')).toBeVisible();
  await expect(page.locator('#palCard')).toBeHidden();
  const bar = await box(page, '.stage-bar');
  expect(bar.bottom).toBeLessThanOrEqual(canvas.top);
  await expect(page.locator('#stageSeg button')).toHaveCount(2);
  await expect(page.locator('#screenSeg button')).toHaveCount(4);
});

test('the page head keeps the icon, the name, Shown and the home page in view, and folds the rest into Page settings', async ({ page }) => {
  await open(page);
  const head = page.locator('#peHead');
  await expect(head.locator('input.icon-input')).toBeVisible();
  await expect(head.locator('input[placeholder="Page name"]')).toHaveValue('Page 1');
  await expect(head.getByText('Shown', { exact: true })).toBeVisible();
  await expect(head.getByRole('button', { name: 'Home page' })).toBeVisible();
  const toggle = page.locator('#pageSettingsBtn');
  await expect(toggle).toHaveText('Page settings');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveAttribute('aria-controls', 'pageSettings');
  // folded: no photo background, appearance, back-home time or housekeeping button on screen
  await expect(page.locator('#pageSettings')).toBeHidden();
  for (const name of ['Replace with template…', 'Duplicate page', 'Export page', 'Clear', 'Delete page']) await expect(head.getByRole('button', { name })).toBeHidden();
  await expect(head.getByLabel('Photo background')).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#pageSettings')).toBeVisible();
  for (const name of ['Replace with template…', 'Duplicate page', 'Export page', 'Clear', 'Delete page']) await expect(head.getByRole('button', { name })).toBeVisible();
  await expect(head.getByLabel('Photo background')).toBeAttached();
  await expect(head.getByText('Back home after')).toBeVisible();
  await expect(head.locator('details[aria-label="Page appearance"]')).toBeVisible();
  await toggle.click();
  await expect(page.locator('#pageSettings')).toBeHidden();
});

test('Page settings stays open while the head is drawn again and when another page is picked', async ({ page }) => {
  await open(page);
  await page.locator('#pageSettingsBtn').click();
  // the photo background switch draws the head again
  await page.locator('#peHead label.check', { hasText: 'Photo background' }).click();
  await expect(page.locator('#peHead select[aria-label="Picture"]')).toBeVisible();
  await expect(page.locator('#pageSettingsBtn')).toHaveAttribute('aria-expanded', 'true');
  // so does the home page button (the first page is the home page already, so pick the second)
  await page.locator('#pageTabs .ptab').nth(1).click();
  await expect(page.locator('#peHead input[placeholder="Page name"]')).toHaveValue('Page 2');
  await expect(page.locator('#pageSettings')).toBeVisible();
  await page.locator('#peHead').getByRole('button', { name: 'Make home' }).click();
  await expect(page.locator('#peHead').getByRole('button', { name: 'Home page' })).toBeVisible();
  await expect(page.locator('#pageSettings')).toBeVisible();
  // and the folded controls still work
  await page.locator('#peHead').getByRole('button', { name: 'Duplicate page' }).click();
  await expect(page.locator('#pageTabs .ptab')).toHaveCount(4);
  await expect(page.locator('#peHead input[placeholder="Page name"]')).toHaveValue(/^Page 2/);
  await expect(page.locator('#pageSettings')).toBeVisible();
});

test('the title and Shown in the compact row still edit the page', async ({ page }) => {
  await open(page);
  await page.locator('#peHead input[placeholder="Page name"]').fill('Desk');
  await expect(page.locator('#pageTabs .ptab').first().locator('.pt-name')).toHaveText('Desk');
  await page.locator('#peHead label.check', { hasText: 'Shown' }).click();
  await expect(page.locator('#pageTabs .ptab').first()).toHaveClass(/\boff\b/);
  expect(await page.evaluate(() => [cfg.pages[0].title, cfg.pages[0].enabled])).toEqual(['Desk', false]);
});

test('thirty-three page chips scroll across their strip, the page actions stay in the heading, and the page does not jump', async ({ page }) => {
  await open(page, { n: 33 });
  const list = page.locator('#pageTabs .ptab-list');
  const m = await list.evaluate((e) => ({ client: e.clientWidth, scroll: e.scrollWidth, height: e.clientHeight }));
  expect(m.scroll).toBeGreaterThan(m.client + 200);
  expect(m.height).toBeLessThan(100);
  await expect(page.locator('#pageActions button')).toHaveCount(3);
  await expect(page.locator('#pageActions').getByRole('button', { name: 'New page' })).toBeAttached();
  const tabs = await box(page, '#pageTabs'), actions = await box(page, '#pageActions');
  expect(actions.bottom).toBeLessThanOrEqual(tabs.top + 1);
  // a chip far to the right is picked without Playwright scrolling the strip first: the strip scrolls itself and the window stays put
  await list.evaluate((e) => { e.scrollLeft = 0; });
  const y = await page.evaluate(() => scrollY);
  await page.locator('#pageTabs .ptab').nth(28).evaluate((el) => el.click());
  await expect(page.locator('#peHead input[placeholder="Page name"]')).toHaveValue('Page 29');
  expect(await page.evaluate(() => scrollY)).toBe(y);
  const after = await page.evaluate(() => { const l = document.querySelector('#pageTabs .ptab-list').getBoundingClientRect(), t = document.querySelector('#pageTabs .ptab.on').getBoundingClientRect(); return { left: t.left - l.left, right: l.right - t.right, scroll: document.querySelector('#pageTabs .ptab-list').scrollLeft }; });
  expect(after.left).toBeGreaterThanOrEqual(-1);
  expect(after.right).toBeGreaterThanOrEqual(-1);
  expect(after.scroll).toBeGreaterThan(100);
  // dragging a tab onto another still reorders
  await list.evaluate((e) => { e.scrollLeft = 0; });
  await page.locator('#pageTabs .ptab').nth(1).dragTo(page.locator('#pageTabs .ptab').nth(3));
  expect(await page.evaluate(() => cfg.pages.slice(0, 4).map((p) => p.title))).toEqual(['Page 1', 'Page 3', 'Page 4', 'Page 2']);
});

test('the right rail scrolls a long inspector while the widget library stays reachable', async ({ page }) => {
  await open(page, { widgets: [{ id: 'pet', type: 'pet', x: 0, y: 0, w: 4, h: 3, options: {} }] });
  await page.locator('#canvas .wb').first().click();
  await expect(page.locator('#inspector')).toContainText('Pet');
  const inspector = await box(page, '#inspector');
  expect(inspector.height).toBeGreaterThan(700); // a widget with many options: taller than the list needs to be
  const rail = page.locator('#peRest');
  expect(await rail.evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
  const scrolls = await rail.evaluate((e) => e.scrollHeight > e.clientHeight + 100);
  expect(scrolls).toBe(true);
  // the inspector and the library are tabs of the same rail; switch to the library and it becomes reachable
  await expect(page.locator('#rail-tab-inspector')).toHaveAttribute('aria-selected', 'true');
  await page.locator('#rail-tab-library').click();
  await page.locator('#palSearch').scrollIntoViewIfNeeded();
  await expect(page.locator('#palSearch')).toBeVisible();
  await page.locator('#palSearch').fill('clock');
  await expect(page.locator('#palette .pal').first()).toBeVisible();
});

test('the list, a drop on the canvas and the inspector work in the new layout', async ({ page }) => {
  await open(page, { height: 1500 });
  await page.locator('#palSearch').fill('note');
  await page.locator('#palette .pal[data-type="note"]').click();
  expect(await page.evaluate(() => cfg.pages[0].widgets.map((w) => w.type))).toEqual(['clock', 'note']);
  // adding a widget opens its inspector; go back to the library for the next add
  await expect(page.locator('#inspector')).toBeVisible();
  await page.locator('#rail-tab-library').click();
  // a drop onto a free cell of the canvas
  const at = await page.evaluate(() => {
    const canvas = document.getElementById('canvas'), r = canvas.getBoundingClientRect(), c = canvas.children[4 * 12 + 8].getBoundingClientRect();
    return { x: c.left + c.width / 2 - r.left, y: c.top + c.height / 2 - r.top };
  });
  await page.locator('#palSearch').fill('forecast');
  await page.locator('#palette .pal[data-type="forecast"]').dragTo(page.locator('#canvas'), { targetPosition: at });
  expect(await page.evaluate(() => cfg.pages[0].widgets.length)).toBe(3);
  // selecting a tile fills the inspector above the widget list in the right rail
  await page.locator('#canvas .wb').first().click();
  await expect(page.locator('#canvas .wb.sel')).toHaveCount(1);
  await expect(page.locator('#inspector')).toContainText('Clock');
  const rail = await box(page, '#peRest'), canvas = await box(page, '#canvas');
  expect(rail.left).toBeGreaterThanOrEqual(canvas.right + 1);
  await expect(page.locator('#inspector')).toBeVisible();
  await page.locator('#rail-tab-library').click();
  await expect(page.locator('#palCard')).toBeVisible();
  await expect(page.locator('#inspector')).toBeHidden();
});

test('in a narrow window the editor is one column with the canvas above the right rail and no sideways scroll', async ({ page }) => {
  await open(page, { n: 12, width: 800, height: 900 });
  const [canvas, rail, head] = [await box(page, '#canvas'), await box(page, '#peRest'), await box(page, '#peHead')];
  expect(rail.top).toBeGreaterThanOrEqual(canvas.bottom);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(head.right).toBeLessThanOrEqual(800);
  // the rail is not sticky in one column, and the page chips stay a single horizontal strip above the editor
  expect(await page.locator('#peRest').evaluate((e) => getComputedStyle(e).position)).toBe('static');
  expect(await page.locator('#pageTabs .ptab-list').evaluate((e) => e.clientHeight)).toBeLessThan(100);
  await page.locator('#rail-tab-inspector').click();
  await expect(page.locator('#inspector')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  expect((await box(page, '#inspector')).top).toBeGreaterThanOrEqual((await box(page, '#canvas')).bottom);
  // the compact row wraps instead of overflowing, and Page settings still opens
  await page.locator('#pageSettingsBtn').click();
  await expect(page.locator('#peHead').getByRole('button', { name: 'Clear' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the builder keeps its two columns at 1024 and stacks at 980 without a sideways scroll', async ({ page }) => {
  await open(page, { width: 1024, height: 900 });
  const wideCanvas = await box(page, '#canvas'), wideRail = await box(page, '#peRest');
  expect(wideRail.left).toBeGreaterThanOrEqual(wideCanvas.right + 1);
  await page.setViewportSize({ width: 980, height: 900 });
  await page.waitForTimeout(200);
  const canvas = await box(page, '#canvas'), rail = await box(page, '#peRest');
  expect(rail.top).toBeGreaterThanOrEqual(canvas.bottom);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('on a phone the page heading and its actions stack above the strip without overflow', async ({ page }) => {
  await open(page, { width: 390, height: 900 });
  const head = await box(page, '.pages-head'), actions = await box(page, '#pageActions'), tabs = await box(page, '#pageTabs');
  expect(actions.top).toBeGreaterThanOrEqual(head.top);
  expect(actions.bottom).toBeLessThanOrEqual(tabs.top);
  await expect(page.locator('#pageActions button')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // the heading must not take the tall flex-basis used by the desktop row
  expect(head.height).toBeLessThan(220);
});

test('the rail tabs switch the visible panel with the keyboard', async ({ page }) => {
  await open(page);
  await page.locator('#rail-tab-library').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#rail-tab-inspector')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#inspector')).toBeVisible();
  await expect(page.locator('#palCard')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#rail-tab-library')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#palCard')).toBeVisible();
});

test('the new strings are translated and the page tabs box has a name', async ({ page }) => {
  await open(page, { language: 'tr' });
  await expect(page.locator('#pageSettingsBtn')).toHaveText('Sayfa ayarları');
  await expect(page.locator('#pageTabs .ptab-list')).toHaveAttribute('aria-label', /\S/);
  await open(page, { language: 'ar' });
  await expect(page.locator('#pageSettingsBtn')).toHaveText('إعدادات الصفحة');
  await expect(page.locator('#pageSettingsBtn')).toHaveAttribute('title', /\S/);
});
