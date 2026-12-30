// Smoke tests for the production build in dist/. Run with `npm test`, which builds first.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const DIST = path.join(__dirname, '..', 'dist');
const PAGES = [
  { url: '/index.html', title: 'Simon Olander | Art and games', section: '#about-me' },
  { url: '/la-lettre.html', title: /\S/, section: '#la-lettre' },
];

function distFile(url) {
  return path.join(DIST, decodeURIComponent(new URL(url).pathname));
}

function isNonEmptyFile(file) {
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  return !!stat && stat.isFile() && stat.size > 0;
}

for (const { url, title, section } of PAGES) {
  test.describe(url, () => {
    let problems;
    let consoleMessages;

    test.beforeEach(async ({ page, baseURL }) => {
      problems = [];
      consoleMessages = [];
      page.on('pageerror', error => problems.push(`Uncaught error: ${error.message}`));
      page.on('console', message => consoleMessages.push(message.text()));

      // Serve dist/ directly, and block third parties (YouTube, unpkg, ...) so that
      // the tests can't fail because of somebody else's outage.
      await page.route('**/*', route => {
        const requestUrl = route.request().url();
        if (new URL(requestUrl).origin !== baseURL) {
          return route.abort();
        }
        const file = distFile(requestUrl);
        if (!isNonEmptyFile(file)) {
          problems.push(`Missing file: ${requestUrl}`);
          return route.fulfill({ status: 404 });
        }
        return route.fulfill({ path: file });
      });

      await page.goto(url);
    });

    test('loads without errors and runs the script', async ({ page }) => {
      await expect(page).toHaveTitle(title);
      await expect(page.locator(section)).toBeVisible();
      expect(consoleMessages).toContain('Hello!');
      expect(problems).toEqual([]);
    });

    test('is styled by Bulma and the custom CSS', async ({ page }) => {
      // Bulma: .section has padding, which an unstyled <section> doesn't
      await expect(page.locator(section)).not.toHaveCSS('padding-top', '0px');
      // Bulma: colors are resolved through its CSS variables
      await expect(page.locator('.hero.is-primary')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      // css/main.css: probe a rule that Bulma doesn't have
      await page.evaluate(() => {
        const probe = document.createElement('div');
        probe.id = 'css-probe';
        probe.className = 'window';
        document.body.append(probe);
      });
      await expect(page.locator('#css-probe')).toHaveCSS('width', '512px');
    });

    test('has working local images', async ({ page, baseURL }) => {
      const broken = await page.evaluate(async origin => {
        const heroUrl = getComputedStyle(document.querySelector('.hero')).backgroundImage.slice(5, -2);
        const imageUrls = [...document.images].map(image => image.src);
        const urls = [heroUrl, ...imageUrls].filter(src => new URL(src, document.baseURI).origin === origin);
        const results = await Promise.all(urls.map(async src => {
          const image = new Image();
          image.src = src;
          return image.decode().then(() => null, () => src);
        }));
        return results.filter(Boolean);
      }, baseURL);
      expect(broken).toEqual([]);
      expect(problems).toEqual([]);
    });

    test('has working local links', async ({ page, baseURL }) => {
      const hrefs = await page.locator('a[href]').evaluateAll(links => links.map(link => link.href));
      const local = hrefs.filter(href => new URL(href).origin === baseURL);

      const broken = [];
      for (const href of new Set(local)) {
        const { pathname, hash } = new URL(href);
        if (pathname !== url) {
          if (!isNonEmptyFile(pathname === '/' ? path.join(DIST, 'index.html') : distFile(href))) {
            broken.push(href);
          }
        } else if (hash) {
          const id = decodeURIComponent(hash.slice(1));
          const exists = await page.evaluate(id => !!document.getElementById(id), id);
          if (!exists) broken.push(href);
        }
      }
      expect(broken).toEqual([]);
    });
  });
}
