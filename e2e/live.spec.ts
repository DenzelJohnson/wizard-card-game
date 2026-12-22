import { catalog, hardModels } from '../src/ai/catalog';
import { readFileSync } from 'node:fs';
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

test('scans a hand, up-card and table, checks order and uses the Hard leader', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium');
  const photo = (name: string) =>
    'data:image/jpeg;base64,' +
    readFileSync('e2e/fixtures/stacky-' + name + '.jpg').toString('base64');
  const requests: string[] = [];
  page.on('request', (req) => {
    if (req.method() !== 'GET') requests.push(req.url());
  });
  await page.addInitScript(() => {
    const streamList: MediaStream[] = [];
    Object.assign(window, { streamList });
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      const source = (window as any).photo;
      if (source) {
        const img = new Image();
        img.src = source;
        await img.decode();
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
      } else {
        canvas.width = 600;
        canvas.height = 410;
        ctx.fillStyle = '#fff8ed';
        ctx.fillRect(0, 0, 600, 410);
        ctx.fillStyle = '#121212';
        ctx.font = 'bold 44px Georgia';
        ctx.fillText('W', 80, 80);
      }
      const stream = canvas.captureStream(10);
      streamList.push(stream);
      return stream;
    };
  });
  await setup(page);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog');
  async function scan(name: string, file?: string) {
    await page.evaluate(
      (src) => {
        (window as any).photo = src;
      },
      file && photo(file),
    );
    await button(name).click();
    await button('Capture').click({ timeout: 6000 });
    await expect(dialog.locator('canvas')).toBeVisible({ timeout: 30000 });
    expect(
      await page.evaluate(() => (window as any).streamList.every((s: MediaStream) => !s.active)),
    ).toBe(true);
  }
  await expect(page.locator('.live-advice')).toContainText(catalog[hardModels[0]].name);
  await scan('Scan hand', 'hand');
  await button('Confirm 7').click({ timeout: 4000 });
  for (const card of [
    'Ace of Clubs',
    'Ten of Clubs',
    'Ace of Diamonds',
    'Jack of Clubs',
    'Queen of Clubs',
    'Two of Diamonds',
    'King of Clubs',
  ]) {
    await expect(button('Remove ' + card)).toBeVisible();
  }
  await button('Give it your best shot').click();
  await expect(page.getByText(/Best guess/)).toBeVisible();
  await scan('Scan face-up card');
  await expect(dialog.getByText(/Check each/)).toBeVisible();
  await dialog.locator('button[aria-pressed]').filter({ hasText: 'Wizard' }).click();
  await button('Confirm 1').click();
  await expect(page.locator('.live-advice strong')).toHaveText(/^Choose /);
  await button('Diamonds').click();
  await expect(page.locator('.live-advice strong')).toHaveText(/^Bid [0-7]$/);
  for (const name of ['Dee', 'Bo', 'Rae', 'Jo'])
    await page.getByLabel(name + ' bid').selectOption('1');
  await button('Start trick 1').click();
  await scan('Scan table', 'queen');
  await expect(dialog.locator('.live-chips button[aria-pressed]')).toHaveCount(1);
  await button('Add manually').click();
  await button('Four of Clubs').click();
  await dialog.getByText('Q♥', { exact: true }).click();
  await button('Three of Clubs').click();
  await button('Confirm 3').click();
  await expect(page.locator('.live-advice strong')).toHaveText(/^Play .* of Clubs$/);
  await expect(button('Play Ace of Diamonds')).toBeDisabled();
  await button('Play Ace of Clubs').click();
  expect(requests).toEqual([]);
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

test('a missing model leaves manual card entry available', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium');
  await page.route('**/cards-v13/detector.onnx', (route) => route.abort());
  await setup(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const frame = document.createElement('canvas');
      frame.getContext('2d')!.fillRect(0, 0, 300, 150);
      return frame.captureStream(10);
    };
  });
  await page.getByRole('button', { name: 'Scan hand' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Capture', { exact: true }).click();
  await expect(dialog.getByText(/Card reader unavailable/)).toBeVisible({ timeout: 15000 });
  await dialog.getByRole('button', { name: 'Ace of Clubs' }).click();
  await dialog.getByText('Confirm 1').click();
  await expect(page.getByRole('button', { name: 'Remove Ace of Clubs' })).toBeVisible();
});

test('reads fanned blue marks, opposite corners and full cards without double counting', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium');
  await setup(page);
  await page.evaluate(
    async (queen) => {
      const photo = new Image();
      photo.src = queen;
      await photo.decode();
      let attempt = 0;
      window.addEventListener('nextCardPhoto', () => attempt++);
      navigator.mediaDevices.getUserMedia = async () => {
        const frame = document.createElement('canvas');
        const ctx = frame.getContext('2d')!;
        if (attempt === 0) {
          frame.width = 1024;
          frame.height = 500;
          ctx.fillStyle = '#fff8e8';
          ctx.fillRect(0, 0, frame.width, frame.height);
          // Simplified printed corner marks. The first two cards expose
          // just their left edge. The next two show both opposite corners.
          function mark(x: number, y: number, angle: number, wizard: boolean) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            ctx.strokeStyle = '#064987';
            ctx.lineWidth = 4;
            ctx.lineJoin = 'round';
            ctx.stroke(
              new Path2D(
                wizard
                  ? 'M-18 -15h10 M-5 -15h10 M8 -15h10 M-14 -15L-7 15L0 -15L7 15L14 -15 M-11 15h8 M3 15h8'
                  : 'M-6 -15H14V-8 M-2 -15V9C-2 18 -15 18 -15 8V4 M-2 0H7 M7 -5V5 M-6 15H15V9',
              ),
            );
            ctx.restore();
          }
          mark(60, 100, -0.35, true);
          mark(124, 74, -0.17, true);
          mark(190, 60, 0, true);
          mark(364, 355, Math.PI, true);
          mark(470, 60, 0, false);
          mark(660, 355, Math.PI, false);
          mark(900, 390, Math.PI + 0.32, false);
        } else {
          // Show just one end of the same physical queen on each retake.
          frame.width = photo.width;
          frame.height = Math.floor(photo.height / 2);
          ctx.drawImage(photo, 0, attempt === 1 ? 0 : -frame.height);
        }
        return frame.captureStream(10);
      };
    },
    'data:image/jpeg;base64,' + readFileSync('e2e/fixtures/stacky-queen.jpg').toString('base64'),
  );
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const cards = page.getByRole('dialog').locator('.live-chips button[aria-pressed]');
  await button('Scan hand').click();
  await button('Capture').click();
  await expect(cards).toHaveCount(5, { timeout: 30000 });
  await expect(cards.filter({ hasText: 'Wizard' })).toHaveCount(3);
  await expect(cards.filter({ hasText: 'Jester' })).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('nextCardPhoto')));
    await button('Retake').click();
    await button('Capture').click();
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText('Q♥');
  }
});
