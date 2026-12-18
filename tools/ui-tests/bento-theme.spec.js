const { test, expect } = require('@playwright/test');

// Bento is a look layered over the complete light (white) and dark (default) surface themes. The look is what makes
// the panel light/dark without forking every theme-specific fix; the base data-theme keeps old light/dark checks alive.
const NOTE = { id: 'note', type: 'note', x: 0, y: 0, w: 6, h: 6, options: { text: 'Hi' } };

async function openPanelConfig(page, theme, display = {}, widgets = [NOTE]) {
  await page.goto('/panel/style.css');
  await page.evaluate(({ theme, display, widgets }) => {
    localStorage.clear();
    localStorage.setItem('pb-demo-config', JSON.stringify({
      night: { enabled: false },
      shortcuts: [],
      display: { idleReturnSec: 0, theme, ...display },
      pages: [{ id: 'p', title: 'P', widgets }],
    }));
  }, { theme, display, widgets });
  await page.goto('/panel/');
  await expect(page.locator('.w').first()).toBeVisible();
}

async function openBento(page, theme, accent) {
  await openPanelConfig(page, theme, { accent });
  await expect(page.locator('.w-note').first()).toBeVisible();
}

const accentOf = (page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());

test('Bento is a light look over the white base and uses its own blue accent', async ({ page }) => {
  await openBento(page, 'bento', '#2dd4bf');
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-theme', 'white');
  await expect(body).toHaveAttribute('data-look', 'bento');
  await expect(body).toHaveCSS('background-color', 'rgb(244, 245, 247)');
  await expect(body).toHaveCSS('color', 'rgb(16, 24, 40)');
  expect(await accentOf(page)).toBe('rgb(59, 108, 246)');
});

test('Bento dark is a dark look over the default base', async ({ page }) => {
  await openBento(page, 'bento-dark', '#2dd4bf');
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-theme', 'default');
  await expect(body).toHaveAttribute('data-look', 'bento-dark');
  await expect(body).toHaveCSS('background-color', 'rgb(12, 14, 18)');
  await expect(body).toHaveCSS('color', 'rgb(238, 242, 246)');
  expect(await accentOf(page)).toBe('rgb(126, 160, 255)');
});

test('a chosen accent still wins over the Bento default', async ({ page }) => {
  await openBento(page, 'bento', '#125c85');
  expect(await accentOf(page)).toBe('rgb(18, 92, 133)');
});

test('switching back to a legacy theme removes the Bento look and its accent', async ({ page }) => {
  await openPanelConfig(page, 'bento', {});
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-look', 'bento');
  await page.evaluate(async () => {
    const demo = JSON.parse(localStorage.getItem('pb-demo-config'));
    demo.display.theme = 'default';
    localStorage.setItem('pb-demo-config', JSON.stringify(demo));
    const { loadConfig } = await import('/panel/main.js');
    await loadConfig();
  });
  await expect(body).toHaveAttribute('data-theme', 'default');
  expect(await body.getAttribute('data-look')).toBeNull();
  expect(await accentOf(page)).toBe('rgb(45, 212, 191)');
});

test('Bento leaves transparent and embedded HTML widgets outside its card surface', async ({ page }) => {
  await openPanelConfig(page, 'bento', {}, [
    { id: 'bare', type: 'html', x: 0, y: 0, w: 6, h: 3, options: { html: '<div>Hi</div>', transparent: true } },
    { id: 'url', type: 'html', x: 6, y: 0, w: 6, h: 3, options: { url: 'http://127.0.0.1:8781/' } },
  ]);
  await expect(page.locator('.w-html')).toHaveCount(2);
  const styles = await page.evaluate(() => {
    const read = (el) => el && {
      cls: String(el.className),
      shadow: getComputedStyle(el).boxShadow,
      border: getComputedStyle(el).borderTopColor,
      radius: getComputedStyle(el).borderTopLeftRadius,
    };
    return { bare: read(document.querySelector('.w-html.bare-html')), url: read(document.querySelector('.w-html.url-html')) };
  });
  expect(styles.bare?.cls).toContain('card');
  expect(styles.bare?.shadow).toBe('none');
  expect(styles.bare?.border).toBe('rgba(0, 0, 0, 0)');
  expect(styles.url).toBeTruthy();
  expect(styles.url.radius).toBe('0px');
});

test('Bento removes its soft shadows on e-ink', async ({ page }) => {
  await openPanelConfig(page, 'bento', { eInk: true }, [
    { id: 'stat', type: 'stat', x: 0, y: 0, w: 3, h: 3, options: { metric: 'cpu' } },
  ]);
  await expect(page.locator('body')).toHaveClass(/\be-ink\b/);
  const shadows = await page.evaluate(() => {
    const card = document.querySelector('.w.card');
    const dots = document.getElementById('dots');
    return { card: card && getComputedStyle(card).boxShadow, dots: dots && getComputedStyle(dots).boxShadow };
  });
  expect(shadows.card).toBe('none');
  expect(shadows.dots).toBe('none');
});

test('Bento respects the no-shadows setting', async ({ page }) => {
  await openPanelConfig(page, 'bento', { noShadows: true }, [
    { id: 'stat', type: 'stat', x: 0, y: 0, w: 3, h: 3, options: { metric: 'cpu' } },
  ]);
  await expect(page.locator('body')).toHaveClass(/\bno-shadows\b/);
  const shadows = await page.evaluate(() => {
    const card = document.querySelector('.w.card');
    const dots = document.getElementById('dots');
    return { card: card && getComputedStyle(card).boxShadow, dots: dots && getComputedStyle(dots).boxShadow };
  });
  expect(shadows.card).toBe('none');
  expect(shadows.dots).toBe('none');
});

test('Settings offers the Bento choices and preserves the chosen one in the panel', async ({ page }) => {
  await page.goto('/settings/#general');
  const theme = page.locator('[data-bind="display.theme"]');
  await expect(theme.locator('option[value="bento"]')).toHaveText('Bento');
  await expect(theme.locator('option[value="bento-dark"]')).toHaveText('Bento dark');
  await theme.selectOption('bento');
  await expect(page.locator('#save')).toBeEnabled();
  await page.locator('#save').click();
  await expect(page.locator('#save')).toBeDisabled();

  await page.goto('/panel/');
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-theme', 'white');
  await expect(body).toHaveAttribute('data-look', 'bento');
});

test('a config without a theme falls back to Bento in the settings form', async ({ page }) => {
  await page.goto('/settings/#general');
  await page.evaluate(async () => {
    const r = await fetch('/api/settings');
    const cfg = await r.json();
    delete cfg.display.theme;
    await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cfg) });
  });
  await page.reload();
  await expect(page.locator('[data-bind="display.theme"]')).toHaveValue('bento');
});

test('Bento light and dark seed the widget appearance ink colour correctly', async ({ page }) => {
  for (const [theme, ink] of [['bento', '#000000'], ['bento-dark', '#ffffff']]) {
    await page.goto('/settings/#general');
    await page.evaluate(async (theme) => {
      const r = await fetch('/api/settings');
      const cfg = await r.json();
      cfg.display.theme = theme;
      await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cfg) });
    }, theme);
    await page.reload();
    await page.goto('/settings/#pages');
    await page.locator('.wb').first().click();
    await page.locator('#widget-tab-appearance').click();
    await expect(page.locator('#widget-panel-appearance input[aria-label="Text color"]')).toHaveValue(ink);
  }
});

test('the settings page loads the Bento surface and keeps its light/dark tokens', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/#pages');
  await expect(page.locator('link[href*="settings-bento.css"]')).toHaveCount(1);
  await expect(page.locator('#palCard')).toBeVisible();
  const light = await page.evaluate(() => {
    const card = document.querySelector('#palCard');
    return {
      accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
      cardBg: getComputedStyle(card).backgroundColor,
      radius: getComputedStyle(card).borderRadius,
      navOn: document.querySelector('#nav a.on') && getComputedStyle(document.querySelector('#nav a.on')).color,
    };
  });
  expect(light.accent).toBe('#3b6cf6');
  expect(light.cardBg).toBe('rgb(255, 255, 255)');
  expect(light.radius).toBe('22px');
  expect(light.navOn).toBe('rgb(47, 94, 242)');

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(page.locator('#palCard')).toBeVisible();
  const dark = await page.evaluate(() => {
    const card = document.querySelector('#palCard');
    return {
      accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
      cardBg: getComputedStyle(card).backgroundColor,
      radius: getComputedStyle(card).borderRadius,
      navOn: document.querySelector('#nav a.on') && getComputedStyle(document.querySelector('#nav a.on')).color,
    };
  });
  expect(dark.accent).toBe('#7ea0ff');
  expect(dark.cardBg).toBe('rgb(20, 23, 29)');
  expect(dark.radius).toBe('22px');
  expect(dark.navOn).toBe('rgb(151, 179, 255)');
});
