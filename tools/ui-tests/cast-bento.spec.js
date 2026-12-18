const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const castFile = path.join(__dirname, '..', '..', 'agent', 'PhoneBox.Agent', 'cast.html');

test('the Share a tab page uses the Bento tokens in light and dark', async ({ page }) => {
  await page.route((url) => url.pathname === '/cast', (route) => route.fulfill({
    status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(castFile, 'utf8'),
  }));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/cast?id=demo');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('link[href*="bento-palette.css"]')).toHaveCount(1);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 245, 247)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(16, 24, 40)');
  await expect(page.locator('.card')).toHaveCSS('border-radius', '22px');
  await expect(page.locator('button.primary')).toHaveCSS('background-color', 'rgb(59, 108, 246)');
  await page.locator('button.primary').hover();
  await expect(page.locator('button.primary')).toHaveCSS('background-color', 'rgb(59, 108, 246)');

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(12, 14, 18)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(238, 242, 246)');
  await expect(page.locator('.card')).toHaveCSS('border-radius', '22px');
  await expect(page.locator('button.primary')).toHaveCSS('background-color', 'rgb(126, 160, 255)');
});
