import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const axeScript = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
let server;
let browser;
let origin;

before(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function fixture(t, width = 1280, height = 720) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  t.after(() => page.context().close());
  page.setDefaultTimeout(3000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin && url.pathname !== '/api/rpc' ? route.continue() : route.abort();
  });
  await page.goto(origin + '/?mode=demo');
  await page.locator('aside').first().waitFor();
  return page;
}

const go = (page, screen) => page.locator('aside button[title="' + screen + '"]').click();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name });

async function scan(page, rules) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: axeScript });
  const violations = await page.evaluate(async rules => {
    const result = await window.axe.run(document, { runOnly: { type: 'rule', values: rules } });
    return result.violations.map(v => [v.id, v.nodes.map(node => node.target)]);
  }, rules);
  assert.deepEqual(violations, []);
}

async function assertReachable(control) {
  await control.scrollIntoViewIfNeeded();
  const reachable = await control.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return el.contains(target) && rect.left >= -1 && rect.right <= innerWidth + 1;
  });
  assert.ok(reachable, 'Clipped or covered control: ' + await control.innerText());
}

for (const [width, height] of [[1024, 768], [1280, 720], [1440, 900], [1920, 1080]]) {
  test('PDS-01 Findings columns and actions at ' + width, async t => {
    const page = await fixture(t, width, height);
    await go(page, 'Review Workspace');
    await tab(page, /Findings/).click();
    const table = page.locator('main table');
    const scrollable = await table.evaluate(el => {
      const box = el.parentElement;
      return box.scrollWidth <= box.clientWidth || /auto|scroll/.test(getComputedStyle(box).overflowX);
    });
    assert.ok(scrollable, 'Findings overflow is clipped');
    for (const label of ['Confidence', 'Status', 'Actions']) {
      await assertReachable(table.getByRole('columnheader', { name: label }));
    }
    const rows = await table.locator('tbody tr').all();
    assert.ok(rows.length > 0);
    for (const row of rows) {
      for (const action of ['Accept', 'Dismiss']) {
        const control = button(row, action);
        await control.focus();
        await assertReachable(control);
        await page.keyboard.press('Enter');
        await row.getByText(action === 'Accept' ? 'Accepted' : 'Dismissed', { exact: true }).waitFor();
      }
    }
  });

  test('PDS-02 rendered pane sizes and separator values at ' + width, async t => {
    const page = await fixture(t, width, height);
    await go(page, 'Review Workspace');
    for (const [panel, selector, direction] of [
      ['file tree', '.review-files', 1], ['inspector', '.review-inspector', -1],
    ]) {
      const bar = page.getByRole('separator', { name: 'Resize ' + panel + ' panel' });
      const pane = page.locator(selector);
      const size = async () => {
        const actual = (await pane.boundingBox()).width;
        const value = Number(await bar.getAttribute('aria-valuenow'));
        assert.ok(Math.abs(value - actual) <= 1, panel + ' reports ' + value + ' but measures ' + actual);
        return actual;
      };
      if (!await bar.isVisible()) {
        assert.equal(width, 1024, 'Expected a resizable divider at desktop width');
        continue;
      }
      const start = await size();
      if (await bar.getAttribute('aria-disabled') === 'true') continue;
      const max = Number(await bar.getAttribute('aria-valuemax'));
      const min = Number(await bar.getAttribute('aria-valuemin'));
      assert.ok(max > min);
      const sign = max - start > 2 ? 1 : -1;
      await bar.press(sign * direction > 0 ? 'ArrowRight' : 'ArrowLeft');
      await page.waitForFunction(({ selector, start }) =>
        Math.abs(document.querySelector(selector).getBoundingClientRect().width - start) > 1, { selector, start });
      const moved = await size();
      assert.ok((moved - start) * sign > 0, 'Keyboard resize had no effect');
      const box = await bar.boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - sign * direction * 24, y, { steps: 4 });
      await page.mouse.up();
      await page.waitForFunction(({ selector, moved }) =>
        Math.abs(document.querySelector(selector).getBoundingClientRect().width - moved) > 1, { selector, moved });
      assert.ok((moved - await size()) * sign > 0, 'Pointer resize had no effect');
      await page.getByLabel('Hide ' + panel + ' panel').click();
      assert.equal(await pane.count(), 0);
      await page.getByLabel('Show ' + panel + ' panel').click();
      if (await bar.isVisible()) await size();
    }
    for (const [hidden, other] of [['inspector', 'file tree'], ['file tree', 'inspector']]) {
      await page.getByLabel('Hide ' + hidden + ' panel').click();
      const bar = page.getByRole('separator', { name: 'Resize ' + other + ' panel' });
      await bar.press('Home');
      assert.equal(await bar.getAttribute('aria-valuenow'), await bar.getAttribute('aria-valuemin'));
      await bar.press('End');
      assert.equal(await bar.getAttribute('aria-valuenow'), await bar.getAttribute('aria-valuemax'));
      await page.getByLabel('Show ' + hidden + ' panel').click();
    }
  });
}

for (const width of [390, 768, 900]) {
  test('PDS-05 narrow navigation and review history at ' + width, async t => {
    const page = await fixture(t, width);
    await assertReachable(button(page, 'Open Review Workspace'));
    await go(page, 'Review Inbox');
    const title = page.getByRole('button', { name: /Enforce settlement/ });
    await assertReachable(title);
    assert.ok((await title.boundingBox()).width > 40);
    await tab(page, /Review History/).click();
    await assertReachable(page.getByRole('columnheader', { name: 'Completed' }));
    await go(page, 'Providers & Settings');
    await assertReachable(page.getByRole('button', { name: /Anthropic/ }).first());
    await assertReachable(button(page, 'Test Connection'));
    await go(page, 'Project Rules');
    await assertReachable(button(page, 'Copy'));
  });
}

test('PDS-06 keyboard scrolling reaches the end of the prompt', async t => {
  const page = await fixture(t);
  await go(page, 'Project Rules');
  await button(page, 'Copy').focus();
  await page.keyboard.press('Tab');
  const prompt = page.locator('main pre');
  assert.ok(await prompt.evaluate(el => document.activeElement.contains(el)));
  await page.keyboard.press('End');
  await page.waitForFunction(() => {
    const region = document.activeElement;
    return region.scrollTop > 0 && region.scrollTop + region.clientHeight >= region.scrollHeight - 1;
  });
  await page.keyboard.press('Tab');
  assert.ok(!await prompt.evaluate(el => document.activeElement.contains(el)));
  await scan(page, ['scrollable-region-focusable']);
});

test('PDS-07 repository selection, graph names and keyboard tabs', async t => {
  const page = await fixture(t);
  const selector = page.locator('header [aria-haspopup="listbox"]');
  await selector.press('Enter');
  await scan(page, ['aria-required-children']);
  await page.keyboard.press('ArrowDown');
  assert.ok(await page.evaluate(() => document.activeElement.matches('[role=option]') ||
    !!document.activeElement.getAttribute('aria-activedescendant')));
  await page.keyboard.press('Escape');
  assert.ok(await selector.evaluate(el => el === document.activeElement));
  await go(page, 'Project Intelligence');
  await scan(page, ['label-content-name-mismatch']);
  for (const [screen, first, second] of [
    ['Review Inbox', /Pull & Merge/, /Review History/],
    ['Review Workspace', /Overview/, /Changes/],
    ['Project Rules', /System Prompt/, /Custom Instructions/],
  ]) {
    await go(page, screen);
    await tab(page, first).press('ArrowRight');
    assert.ok(await tab(page, second).evaluate(el => el === document.activeElement));
    await page.keyboard.press('Home');
    assert.ok(await tab(page, first).evaluate(el => el === document.activeElement));
  }
});

test('PDS-08 narrow home button and inline and split comment targets', async t => {
  const page = await fixture(t, 390);
  await go(page, 'Review Workspace');
  for (const mode of ['Inline', 'Side-by-side']) {
    await button(page, mode).click();
    await page.locator('button[aria-label^="Add comment on line"]').first().waitFor();
    await scan(page, ['button-name', 'target-size']);
  }
});

test('PDS-09 input boundaries and text contrast in both themes', async t => {
  const page = await fixture(t);
  await go(page, 'Review Workspace');
  for (const theme of ['light', 'dark']) {
    await button(page, 'Switch to ' + theme + ' theme').click();
    const contrast = await page.getByLabel('Filter changed files').evaluate(el => {
      const style = getComputedStyle(el);
      const luminance = color => color.match(/\d+/g).slice(0, 3).map(Number)
        .map(n => n / 255)
        .map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
        .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
      const [dark, light] = [style.borderTopColor, style.backgroundColor].map(luminance).sort((a, b) => a - b);
      return (light + 0.05) / (dark + 0.05);
    });
    assert.ok(contrast >= 3, theme + ' control border contrast ' + contrast);
    await scan(page, ['color-contrast']);
    await page.reload();
    await button(page, 'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' theme').waitFor();
    await go(page, 'Review Workspace');
  }
});

test('PDS-10 failed bootstrap never advertises a ready database', async t => {
  const page = await fixture(t);
  const pending = Promise.withResolvers();
  t.after(() => pending.resolve());
  await page.route('**/api/rpc', async route => {
    await pending.promise;
    await route.fulfill({ json: { jsonrpc: '2.0', id: 1, error: { code: -1, message: 'Fixture offline' } } });
  });
  const request = page.waitForRequest('**/api/rpc');
  await page.goto(origin + '/');
  await request;
  await page.locator('header').waitFor();
  const ready = page.getByText(/SQLite workspace ready/);
  const premature = await ready.count();
  pending.resolve();
  await page.getByRole('alert').filter({ hasText: 'Fixture offline' }).waitFor();
  assert.equal(premature, 0);
  assert.equal(await ready.count(), 0);
  await button(page, 'Open Demo Mode').click();
  await button(page, 'Open Review Workspace').waitFor();
});

test('PDS-11 compact density persists and changes table rows', async t => {
  const page = await fixture(t);
  const rowHeight = async () => {
    await go(page, 'Review Workspace');
    await tab(page, /Findings/).click();
    return (await page.locator('main tbody tr').first().boundingBox()).height;
  };
  const comfortable = await rowHeight();
  await go(page, 'Providers & Settings');
  await button(page, 'Appearance').click();
  await page.getByRole('button', { name: /^Compact$/i }).click();
  await page.reload();
  await page.locator('html[data-density="compact"]').waitFor();
  assert.ok(await rowHeight() < comfortable);
});

test('PDS-12 reduced motion avoids animated finding jumps', async t => {
  const page = await fixture(t);
  await page.addInitScript(() => {
    window.findingScroll = [];
    const scroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      if (this.id.startsWith('diff-line-')) window.findingScroll.push(options?.behavior);
      return scroll.call(this, options);
    };
  });
  await page.reload();
  await go(page, 'Review Workspace');
  await page.locator('.review-inspector button').filter({ hasText: 'Timing-unsafe' }).click();
  await page.waitForFunction(() => window.findingScroll.length > 0);
  assert.ok(!await page.evaluate(() => window.findingScroll.includes('smooth')));
});
