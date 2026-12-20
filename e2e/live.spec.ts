import { expect, test, type Page } from '@playwright/test';

async function openAssistant(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Live AI Assistant' }).click();
}

async function setup(page: Page) {
  await openAssistant(page);
  const start = page.getByRole('button', { name: 'Start Game' });
  await expect(start).toBeDisabled();
  for (const [i, name] of ['Dee', 'Bo', 'Rae', 'Jo'].entries()) {
    await page.getByLabel(i ? 'Player ' + (i + 1) : 'Your name', { exact: true }).fill(name);
  }
  await expect(start).toBeDisabled();
  await page.getByLabel('First dealer').selectOption('0');
  await start.click();
}

test('keeps live mode off desktop and recognizes iPad desktop mode', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium');
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByText('Live AI Assistant')).toHaveCount(0);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    Object.defineProperty(navigator, 'userAgent', {
      get: () => 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
    });
  });
  await page.setViewportSize({ width: 820, height: 1180 });
  await setup(page);
  await expect(page.getByRole('button', { name: 'Scan hand' })).toBeVisible();
});

test('scans a hand, up-card and table, checks order and uses Isagi', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium');
  await page.addInitScript(() => {
    const streamList: MediaStream[] = [];
    Object.assign(window, { streamList });
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1400;
      canvas.height = 620;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#18432e';
      ctx.fillRect(0, 0, 1400, 620);
      const row = (window as any).row ?? ['2♣', '10♦', 'J♥', 'A♠', '8♥', 'W', 'J'];
      row.forEach((c: string, i: number) => {
        ctx.save();
        ctx.translate(80 + 180 * i, 150);
        ctx.rotate(i % 2 ? 0.09 : -0.08);
        ctx.fillStyle = '#fff8ed';
        ctx.fillRect(-36, -62, 178, 300);
        ctx.fillStyle = /♥|♦/.test(c) ? '#aa1820' : '#121212';
        ctx.textAlign = 'center';
        ctx.font = 'bold 38px Georgia';
        ctx.fillText(c.length === 1 ? c : c.slice(0, -1), 0, 0);
        if (c.length > 1) ctx.fillText(c.slice(-1), 0, 40);
        ctx.restore();
      });
      const stream = canvas.captureStream(10);
      streamList.push(stream);
      return stream;
    };
  });
  await setup(page);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  async function scan(name: string, cards?: string[]) {
    await page.evaluate((row) => {
      (window as any).row = row;
    }, cards);
    await button(name).click();
    await button('Capture').click({ timeout: 6000 });
    await expect(page.getByRole('dialog').locator('canvas')).toBeVisible();
    expect(
      await page.evaluate(() => (window as any).streamList.every((s: MediaStream) => !s.active)),
    ).toBe(true);
  }
  await scan('Scan hand');
  await button('Confirm 7').click({ timeout: 4000 });
  await expect(button('Remove Jack of Hearts')).toBeVisible();
  await button('Give it your best shot').click();
  await expect(page.getByText(/Best guess/)).toBeVisible();
  await scan('Scan face-up card', ['W']);
  await button('Confirm 1').click();
  await expect(page.locator('.live-advice strong')).toHaveText(/^Choose /);
  await button('Diamonds').click();
  await expect(page.locator('.live-advice strong')).toHaveText(/^Bid [0-7]$/);
  for (const name of ['Dee', 'Bo', 'Rae', 'Jo'])
    await page.getByLabel(name + ' bid').selectOption('1');
  await button('Start trick 1').click();
  await scan('Scan table', ['K♦', '4♣', '3♣']);
  const dialog = page.getByRole('dialog');
  for (const c of ['4♣', '3♣', 'K♦']) await dialog.getByText(c, { exact: true }).click();
  await button('Confirm 3').click();
  await expect(page.locator('.live-advice strong')).toHaveText(
    /^Play (Two of Clubs|Jester|Wizard)$/,
  );
  await expect(button('Play Ace of Spades')).toBeDisabled();
  await button('Play Wizard').click();
  await expect(page.getByText('Dee won trick 1.')).toBeVisible();
  await button('Undo last play').click();
  await openAssistant(page);
  await expect(page.getByText('Trick 1 · Your turn')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('recovers from denied camera, edits a round and scores, then rotates dealer', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium');
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new Error('denied');
    };
  });
  await setup(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Edit round & scores').click();
  await page.getByRole('combobox', { name: 'Round', exact: true }).selectOption('7');
  await page.getByLabel('Dee score').fill('-20');
  await button('Change round').click();
  await button('Scan hand').click();
  await expect(page.getByRole('alert')).toHaveText(/Camera unavailable/);
  await page.getByRole('dialog').getByText('Enter manually').click();
  await button('Wizard').click();
  await button('Confirm 1').click();
  await button('Enter manually').click();
  await button('Jester').click();
  await button('Confirm 1').click();
  await expect(page.getByText('No trump')).toBeVisible();
  await button('Track plays with missing bids').click();
  await button('Enter manually').click();
  await button('Two of Clubs').click();
  await button('Confirm 1').click();
  await button('Give it your best shot').click();
  await expect(page.getByText('Play Wizard', { exact: true })).toBeVisible();
  await button('Play Wizard').click();
  await button('Enter manually').click();
  await button('Three of Clubs').click();
  await button('Four of Clubs').click();
  await button('Confirm 2').click();
  await expect(button('Next round')).toBeDisabled();
  for (const name of ['Dee', 'Bo', 'Rae', 'Jo'])
    await page.getByLabel(name + ' bid').selectOption(name === 'Dee' ? '1' : '0');
  await button('Next round').click();
  await expect(page.getByText('Round 8 of 13')).toBeVisible();
  await expect(page.getByText(/2 cards · Jo deals/)).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Dee (you)' }).locator('td').last(),
  ).toHaveText('10');
});
