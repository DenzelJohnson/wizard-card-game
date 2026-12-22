import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { catalog, hardModels } from '../src/ai/catalog';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../src/multiplayer/config';

const leaders = hardModels.map((name) => ({ name, label: catalog[name].name }));
const SEED_PATH = '/?seed=42';
const VISUAL_REVIEW_DIR = path.join(process.cwd(), 'test-results', 'visual-review');
const MAX_GAME_TRANSITIONS = 1_200;
const errorsByPage = new WeakMap<Page, string[]>();

type GameSnapshot = {
  readonly phase: string;
  readonly round: number;
  readonly activePlayer: string;
  readonly signature: string;
};

type AuthoritativeView = {
  readonly phase: string;
  readonly round: string;
  readonly activePlayer: string;
  readonly prompt: string;
  readonly seats: readonly string[];
  readonly humanCards: readonly string[];
  readonly trickCards: readonly string[];
};

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  errorsByPage.set(page, errors);
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console.error: ${message.text()}`);
    }
  });
});

test.afterEach(async ({ page }) => {
  expect(errorsByPage.get(page) ?? [], 'browser console and page errors').toEqual([]);
});

test('creates a private room, joins from another browser, and starts a shared game', async ({
  browser,
  page: host,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop multiplayer coverage');
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  const baseUrl = String(testInfo.project.use.baseURL ?? 'http://127.0.0.1:4173');

  try {
    await host.goto(baseUrl);
    await openAISetup(host);
    await host.getByRole('radio', { name: '1 → 15' }).check();
    await host.getByRole('button', { name: 'Menu' }).click();
    await host.getByRole('button', { name: 'Play vs Friends' }).click();
    await host.getByLabel('Your name').fill('Denzel');
    const published = Boolean(process.env.PLAYWRIGHT_BASE_URL && !process.env.VITE_TEST_SUPABASE_URL);
    await host.getByLabel('Player 3 difficulty').selectOption(published ? 'hard' : 'medium');
    await host.getByLabel('Player 3 opponent model').selectOption(published ? 'cell-2' : 'advanced');
    await host.getByLabel('Player 4 difficulty').selectOption('hard');
    await host.getByLabel('Player 4 opponent model').selectOption(leaders[0].name);
    await host.getByRole('button', { name: 'Create Room' }).click();
    const heading = host.getByRole('heading', { name: /^Room [A-Z0-9]{6}$/ });
    await expect(heading).toBeVisible({ timeout: 20_000 });
    if (process.env.VITE_TEST_SUPABASE_URL) {
      const invalid = await supabaseRequest(host, '/rest/v1/rpc/create_configured_wizard_room', {
        method: 'POST',
        body: { p_display_name: 'Test', p_computers: { mira: 'not-a-policy' } },
      });
      expect(invalid.status).toBe(400);
      expect(invalid.data).toMatchObject({ message: 'Invalid computer seats' });
    }
    const code = (await heading.textContent())?.replace('Room ', '') ?? '';

    await guest.goto(baseUrl);
    await guest.getByRole('button', { name: 'Play vs Friends' }).click();
    await guest.getByLabel('Your name').fill('Alex');
    await guest.getByLabel('Room code').fill(code);
    await guest.getByRole('button', { name: 'Join Room' }).click();
    await expect(guest.getByRole('heading', { name: `Room ${code}` })).toBeVisible({ timeout: 20_000 });
    await expect(guest.getByText('Computer · hard · ' + leaders[0].label)).toBeVisible();
    if (published) await expect(guest.getByText('Computer · hard · Komugi')).toBeVisible();
    else await expect(guest.getByText('Raven', { exact: true })).toBeVisible();
    await expect(host.getByText('2 of 2 people joined')).toBeVisible({ timeout: 20_000 });

    await host.getByRole('button', { name: 'Start Game' }).click();
    await expect(host.getByRole('heading', { name: 'Wizard game table' })).toBeVisible({ timeout: 20_000 });
    await expect(guest.getByRole('heading', { name: 'Wizard game table' })).toBeVisible({ timeout: 20_000 });
    await expect(guest.getByRole('region', { name: 'Alex seat' })).toHaveClass(/player-seat--bottom/);

    // Keep database rejection tests on the disposable test stack.
    if (!published) {
      for (const viewer of [host, guest]) {
        await expect(viewer.getByRole('region', { name: 'Raven seat' })).toBeVisible();
      }
      const roomLookup = await supabaseRequest(guest, `/rest/v1/wizard_rooms?room_code=eq.${code}&select=id,revision`);
      expect(roomLookup.status).toBe(200);
      const roomId = (roomLookup.data as Array<{ id: string; revision: number }>)[0]?.id;
      const revision = (roomLookup.data as Array<{ id: string; revision: number }>)[0]?.revision;
      expect(roomId).toBeTruthy();
      const hiddenFullState = await supabaseRequest(guest, `/rest/v1/wizard_game_states?room_id=eq.${roomId}&select=*`);
      expect(hiddenFullState).toEqual({ status: 200, data: [] });
      const privateState = await supabaseRequest(guest, `/rest/v1/wizard_player_states?room_id=eq.${roomId}&select=user_id`);
      expect(privateState.status).toBe(200);
      expect(privateState.data).toHaveLength(1);
      const directWrite = await supabaseRequest(guest, `/rest/v1/wizard_rooms?id=eq.${roomId}`, {
        method: 'PATCH', body: { status: 'finished' },
      });
      expect(directWrite.status).toBeGreaterThanOrEqual(400);
      const malformedAction = await supabaseRequest(guest, '/rest/v1/rpc/submit_wizard_action', {
        method: 'POST', body: { p_room_id: roomId, p_expected_revision: revision, p_action: {} },
      });
      expect(malformedAction.status).toBeGreaterThanOrEqual(400);
    }

    for (let transition = 0; transition < 24; transition += 1) {
      const snapshot = await readGameSnapshot(host);
      if (snapshot.phase === 'bidding') break;
      if (snapshot.phase === 'choose-trump' && snapshot.activePlayer === 'human') {
        await host.getByRole('group', { name: 'Choose trump' }).getByRole('button').first().click();
      } else if (snapshot.phase === 'choose-trump' && snapshot.activePlayer === 'ember') {
        await guest.getByRole('group', { name: 'Choose trump' }).getByRole('button').first().click();
      }
      await waitForGameChange(host, snapshot.signature);
    }

    await expect(host.getByRole('button', { name: /^Bid \d+$/ }).first()).toBeEnabled();
    await expect(guest.getByRole('button', { name: /^Bid \d+$/ }).first()).toBeEnabled();
    await expect(host.locator('.human-hand [data-card-id]')).toHaveCount(7);
    await expect(guest.locator('.human-hand [data-card-id]')).toHaveCount(7);
    await expect(host.locator('.bid-panel button')).toHaveCount(8);
    await expect(guest.locator('.bid-panel button')).toHaveCount(8);
    await host.getByRole('button', { name: 'Bid 7', exact: true }).click();
    await expect(host.getByRole('status')).toHaveText(/Bid locked/i);
    for (const text of await host.locator('.seat-table-stats').allTextContents()) {
      expect(text).not.toContain('Bid');
    }
    await guest.getByRole('button', { name: 'Bid 5', exact: true }).click();
    await expect.poll(async () => (await readGameSnapshot(host)).phase).toBe('playing');
    await expect(host.getByLabel('Denzel round stats')).toContainText('Bid');
    await expect(guest.getByLabel('Alex round stats')).toContainText('Bid');

    let guestActionReachedHost = false;
    for (let transition = 0; transition < 24 && !guestActionReachedHost; transition += 1) {
      const hostBefore = await readGameSnapshot(host);
      if (hostBefore.activePlayer === 'human') {
        await chooseFirstHumanAction(host, hostBefore);
      } else if (hostBefore.activePlayer === 'ember') {
        await expect.poll(async () => (await readGameSnapshot(guest)).activePlayer).toBe('ember');
        const guestBefore = await readGameSnapshot(guest);
        await chooseFirstHumanAction(guest, guestBefore);
        await waitForGameChange(host, hostBefore.signature);
        guestActionReachedHost = true;
      } else {
        await waitForGameChange(host, hostBefore.signature);
      }
    }
    expect(guestActionReachedHost, 'the guest action reached the authoritative host').toBe(true);
  } finally {
    if (await host.getByRole('button', { name: 'Return Home' }).isVisible().catch(() => false)) {
      await host.getByRole('button', { name: 'Return Home' }).click();
      // The lobby returns home directly if room creation fails.
      const confirm = host.getByRole('button', { name: 'Return Home and Abandon Match' });
      if (await confirm.isVisible()) await confirm.click();
    } else if (await host.getByRole('button', { name: 'Leave Room' }).isVisible().catch(() => false)) {
      await host.getByRole('button', { name: 'Leave Room' }).click();
    }
    await guestContext.close();
  }
});

test('navigates the two play modes and configures independent seats', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(2);
  await page.getByRole('button', { name: 'Play vs Friends' }).click();
  await expect(page.getByRole('heading', { name: 'Play with friends' })).toBeVisible();
  await page.getByLabel('Player 4 type').selectOption('person');
  await page.getByLabel('Player 1 type').selectOption('computer');
  await page.getByLabel('Player 1 difficulty').selectOption('hard');
  await page.getByLabel('Player 3 difficulty').selectOption('medium');
  await expect(page.getByLabel('Player 1 opponent model').locator('option')).toHaveCount(leaders.length);
  await expect(page.getByLabel('Player 3 opponent model').locator('option')).toHaveCount(8);
  await expectNoDocumentOverflow(page);
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole('button', { name: 'Home' }).click();
  await openAISetup(page);
  await page.getByRole('button', { name: 'Easy' }).click();
  await expect(page.getByRole('heading', { name: 'Wizard game table' })).toBeVisible();
  await expect(menu).toHaveCount(0);
});

test('defaults to seven and saves the Easy and Medium setting separately from the match', async ({ page }) => {
  await openFresh(page, SEED_PATH);
  const standard = page.getByRole('radio', { name: '7 → 1 → 7' });
  const classic = page.getByRole('radio', { name: '1 → 15' });
  await expect(standard).toBeChecked();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await screenshot(page, `menu-home-${test.info().project.name}.png`);
  await page.getByRole('button', { name: 'Medium' }).click();
  const picker = page.getByRole('combobox', { name: 'Opponent model' });
  await expect(picker).toHaveValue('classic-medium');
  await expect(picker.locator('option')).toHaveCount(8);
  await picker.selectOption('advanced');
  await expectNoDocumentOverflow(page);
  await screenshot(page, `menu-medium-${test.info().project.name}.png`);
  await page.getByRole('button', { name: 'Start Medium match' }).click();
  await reachHumanPhase(page, 'bidding');
  await expect(page.locator('.human-hand [data-card-id]')).toHaveCount(7);
  await expect(page.locator('.bid-panel button')).toHaveCount(8);
  await page.reload();
  await openAISetup(page);
  await classic.check();
  await page.reload();
  await openAISetup(page);
  await expect(classic).toBeChecked();
  await page.getByRole('button', { name: 'Continue Game' }).click();
  await reachHumanPhase(page, 'bidding');
  await expect(page.locator('.human-hand [data-card-id]')).toHaveCount(7);
  await expect(page.locator('.move-help')).toHaveCount(0);
  await page.getByRole('button', { name: 'Score Sheet' }).click();
  await expect(page.getByText('Medium · Raven')).toBeVisible();
  await page.getByRole('button', { name: 'Close score sheet' }).click();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await page.getByRole('button', { name: 'Restart Match' }).click();
  await reachHumanPhase(page, 'bidding');
  await expect(page.locator('.human-hand [data-card-id]')).toHaveCount(7);
  await page.getByRole('button', { name: 'Score Sheet' }).click();
  await expect(page.getByText('Medium · Raven')).toBeVisible();
  await page.reload();
  await openAISetup(page);
  await page.getByRole('button', { name: 'Easy' }).click();
  await page.getByRole('button', { name: 'Start New Game' }).click();
  await reachHumanPhase(page, 'bidding');
  await expect(page.locator('.human-hand [data-card-id]')).toHaveCount(1);
  await expect(page.locator('.bid-panel button')).toHaveCount(2);
});

for (const [mode, models] of [
  ['Hard', ['cell-8', 'cell-3', 'cell-2']],
  ['Medium', ['advanced', 'classic-medium', 'stat-64']],
] as const) {
  test(`keeps individual ${mode} opponents through a reload and restart`, async ({ page }, testInfo) => {
    await openFresh(page, SEED_PATH);
    await page.getByRole('radio', { name: '1 → 15' }).check();
    await page.getByRole('button', { name: mode, exact: true }).click();
    await page.getByRole('button', { name: 'Pick individually' }).click();
    const seats = mode === 'Medium' ? ['Left', 'Across', 'Right'] : ['Ember', 'Rowan', 'Mira'];
    for (const [index, name] of seats.entries()) {
      const picker = page.getByRole('combobox', { name, exact: true });
      await picker.selectOption(models[index]);
      await expect(picker).toHaveValue(models[index]);
      await expect(picker.locator('option:checked')).toContainText(catalog[models[index]].name);
    }
    await expectNoDocumentOverflow(page);
    await screenshot(page, `individual-${mode}-${testInfo.project.name}.png`);
    const info = page.getByRole('button', { name: `Model details for ${seats[2]}` });
    await info.click();
    await expect(page.getByText(catalog[models[2]].description)).toBeVisible();
    await expectNoDocumentOverflow(page);
    await info.click();
    await page.getByRole('button', { name: `Start ${mode} match` }).click();
    await reachHumanPhase(page, 'bidding');
    await page.reload();
    await openAISetup(page);
    await page.getByRole('button', { name: 'Continue Game' }).click();
    for (const restart of [false, true]) {
      if (restart) {
        await page.getByRole('button', { name: 'Restart', exact: true }).click();
        await page.getByRole('button', { name: 'Restart Match' }).click();
      }
      await reachHumanPhase(page, 'bidding');
      await expect(page.locator('.human-hand [data-card-id]')).toHaveCount(mode === 'Hard' ? 7 : 1);
      await expect(page.locator('.move-help')).toHaveCount(mode === 'Hard' ? 1 : 0);
      await expect(page.locator('.opponent-seats .player-seat__name')).toHaveText(
        models.map((model) => catalog[model].name),
      );
      await page.getByRole('button', { name: 'Score Sheet' }).click();
      const lineup = page.locator('.score-opponents');
      await expect(lineup.locator('dt')).toHaveText(seats);
      await expect(lineup.locator('dd')).toHaveText(models.map((model) => catalog[model].name));
      await expectNoDocumentOverflow(page);
      await page.getByRole('button', { name: 'Close score sheet' }).click();
    }
    await driveUntilPhase(page, 'round-result');
    const scores = page.getByRole('list', { name: 'Round 1 scores' });
    for (const model of models) {
      await expect(scores.getByRole('heading', { name: catalog[model].name, exact: true })).toBeVisible();
    }
    await expectNoDocumentOverflow(page);
    await screenshot(page, `scores-${mode}-${testInfo.project.name}.png`);
  });
}

for (const { name: model, label } of leaders) {
  test(`plays a hand with the released ${model} model and resumes its score sheet`, async ({ page }, testInfo) => {
    const base = String(testInfo.project.use.baseURL);
    await page.goto(base);
    await openAISetup(page);
    await page.getByRole('button', { name: 'Hard', exact: true }).click();
    const picker = page.getByRole('combobox', { name: 'Opponent model' });
    await picker.selectOption(model);
    await expect(picker).toHaveValue(model);
    await expect(page.locator('.model-choice > span')).toContainText(label);
    await expect(page.locator('#opponent-details')).toContainText(catalog[model].description);
    await expectNoDocumentOverflow(page);
    await page.getByRole('button', { name: 'Start Hard match' }).click();
    await reachHumanPhase(page, 'bidding');
    await expect(page.locator('.bid-panel button')).toHaveCount(8);
    await page.getByRole('button', { name: 'Bid 2', exact: true }).click();
    await driveUntilPhase(page, 'round-result');
    await page.reload();
    await openAISetup(page);
    await page.getByRole('button', { name: 'Continue Game' }).click();
    await page.getByRole('button', { name: 'Score Sheet' }).click();
    await expect(page.getByText(`Hard · ${label}`)).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('table')).toBeVisible();
  });
}

test('Hard help highlights trump, bid and a legal card without making a move', async ({ page }, testInfo) => {
  // Seed 56 puts the human on the button and turns up a Wizard.
  await openFresh(page, '/?seed=56');
  await page.getByRole('button', { name: 'Hard', exact: true }).click();
  await page.getByRole('combobox', { name: 'Opponent model' }).selectOption(leaders[0].name);
  await page.getByRole('button', { name: 'Start Hard match' }).click();
  const help = page.getByRole('button', { name: `Show hint from ${leaders[0].label}` });
  await expect(help).toHaveAttribute('title', `Get a hint from ${leaders[0].label}`);
  for (const [phase, area] of [
    ['choose-trump', '.trump-panel'],
    ['bidding', '.bid-panel'],
    ['playing', '.human-hand'],
  ]) {
    await expect(gameState(page)).toHaveAttribute('data-phase', phase);
    await expect(help).toHaveAttribute('aria-pressed', 'false');
    const marked = page.locator(area + ' button[data-suggested]');
    await expect(marked).toHaveCount(0);
    const box = await help.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box!.width).toBeGreaterThanOrEqual(43);
    expect(box!.x + box!.width).toBeGreaterThan(viewport.width - 25);
    expect(box!.y + box!.height).toBeGreaterThan(viewport.height - 25);
    await help.click();
    await expect(help).toHaveAttribute('aria-pressed', 'true');
    await expect(marked).toHaveCount(1);
    await expect(marked).toBeEnabled();
    await expect(gameState(page)).toHaveAttribute('data-phase', phase);
    await expect(page.locator('.move-hint')).toHaveText(
      phase === 'choose-trump' ? /^Choose (Hearts|Clubs|Spades|Diamonds)$/ : /^(Bid|Play) /,
    );
    await expectNoDocumentOverflow(page);
    await expect.poll(() => tableLayoutIssues(page)).toEqual([]);
    await screenshot(page, `hint-${phase}-${testInfo.project.name}.png`);
    const text = await page.locator('.move-hint').textContent();
    await help.click();
    await expect(marked).toHaveCount(0);
    await help.click();
    await expect(page.locator('.move-hint')).toHaveText(text!);
    await marked.click();
  }
  await expect(page.locator('[data-suggested]')).toHaveCount(0);
});

test('solo Hard move tools suggest grades before decisions and analyze the moves I make', async ({ page }) => {
  await openFresh(page, '/?seed=56');
  await page.getByRole('button', { name: 'Hard', exact: true }).click();
  await page.getByRole('button', { name: 'Start Hard match' }).click();
  const analyzer = page.getByRole('button', { name: 'Move Analyzer' });
  const suggestor = page.getByRole('button', { name: 'Move Suggestor' });
  const feedback = page.locator('.move-feedback');
  await expect(analyzer).toHaveAttribute('title', `${leaders[0].label} grades your moves after you make them`);
  await expect(suggestor).toHaveAttribute('title', `Show ${leaders[0].label}’s grades before you choose a move`);
  await expect(analyzer).toHaveAttribute('aria-pressed', 'false');
  await expect(suggestor).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-move-grade]')).toHaveCount(0);

  // Analyzer by itself never reveals a grade before selecting an option.
  await analyzer.click();
  await expect(analyzer).toHaveAttribute('aria-pressed', 'true');
  const trump = page.locator('.trump-panel button').first();
  await expect(trump.locator('[data-move-grade]')).toHaveCount(0);
  await trump.click();
  await expect(feedback.locator('[data-move-grade]')).toHaveText(/Brilliant|Textbook|Inaccuracy|Mistake|Blunder|Alternative/);

  await reachHumanPhase(page, 'bidding');
  await suggestor.click();
  await expect(page.locator('.bid-panel button [data-move-grade]')).toHaveCount(8);
  const bid = page.getByRole('button', { name: 'Bid 2', exact: true });
  const help = page.getByRole('button', { name: `Show hint from ${leaders[0].label}` });
  await help.click();
  const recommended = page.locator('.bid-panel button[data-suggested] [data-move-grade]');
  await expect(recommended).toHaveText(/Brilliant|Textbook/);
  await expect(recommended).toHaveAttribute('title', new RegExp(leaders[0].label));
  await help.click();
  const bidGrade = await bid.locator('[data-move-grade]').innerText();
  await expect(gameState(page)).toHaveAttribute('data-phase', 'bidding');
  await bid.click();
  await expect(feedback).toContainText('Bid 2');
  await expect(feedback.locator('[data-move-grade]')).toHaveText(bidGrade);

  await reachHumanPhase(page, 'playing');
  const cards = page.getByTestId('legal-card');
  await expect.poll(async () => {
    const legal = await cards.count();
    const graded = await cards.locator('[data-move-grade]').count();
    return legal > 0 && graded === legal;
  }).toBe(true);
  await expect(page.locator('.human-hand button:disabled [data-move-grade]')).toHaveCount(0);
  const card = cards.first();
  const cardGrade = await card.locator('[data-move-grade]').innerText();
  await expectNoDocumentOverflow(page);
  await expect.poll(() => tableLayoutIssues(page)).toEqual([]);
  await card.click();
  await expect(feedback).toContainText('Play ');
  await expect(feedback.locator('[data-move-grade]')).toHaveText(cardGrade);

  await suggestor.click();
  await expect(page.locator('.human-hand [data-move-grade]')).toHaveCount(0);
  await analyzer.click();
  await expect(feedback).toHaveCount(0);
});

test('round review replays each player’s cards and matches prior advisor grades in either mode', async ({ page }) => {
  await openFresh(page, '/?seed=56');
  await page.getByRole('button', { name: 'Hard', exact: true }).click();
  await page.getByRole('combobox', { name: 'Opponent model' }).selectOption('council-t');
  await page.getByRole('button', { name: 'Start Hard match' }).click();
  const review = page.getByRole('button', { name: 'Round review', exact: true });
  const suggestor = page.getByRole('button', { name: 'Move Suggestor' });
  const analyzer = page.getByRole('button', { name: 'Move Analyzer' });
  await expect(review).toHaveCount(0);
  await suggestor.click();
  const dialog = page.getByRole('dialog', { name: 'Round review' });
  const standings = dialog.getByRole('table', { name: 'Round standings' });
  const scores = () => standings.locator('tbody tr').evaluateAll((rows) => rows.map((row) =>
    Array.from(row.querySelectorAll('td')).map((cell) => Number(cell.textContent)),
  ));

  await reachHumanPhase(page, 'bidding');
  await review.click();
  await expect(standings.getByText('Unrevealed', { exact: true })).toHaveCount(4);
  await dialog.getByRole('button', { name: 'Close round review' }).click();
  await page.getByRole('button', { name: 'Bid 2', exact: true }).click();
  const firstPlay = await reachHumanPhase(page, 'playing');
  const hand = page.locator('.human-hand [data-card-id]');
  const openingCards = await hand.evaluateAll((cards) => cards.map((card) => card.getAttribute('data-card-id')));
  const legalCards = page.getByTestId('legal-card');
  await expect.poll(async () => legalCards.locator('[data-move-grade]').count()).toBe(await legalCards.count());
  const previewGrades = await legalCards.evaluateAll((cards) => cards.map((card) => [
    card.getAttribute('data-card-id'), card.querySelector('[data-move-grade]')?.textContent,
  ]));
  const played = await legalCards.first().getAttribute('data-card-id');
  await legalCards.first().click();
  await waitForGameChange(page, firstPlay.signature);
  await reachHumanPhase(page, 'playing');
  await expectNoDocumentOverflow(page);
  await review.click();
  await expect(dialog).toBeVisible();
  await expect(standings.getByText('Unrevealed', { exact: true })).toHaveCount(0);
  expect((await scores())[0][0]).toBe(2);
  expect((await scores()).reduce((total, [, tricks]) => total + tricks, 0)).toBe(1);
  const startingCards = dialog.getByRole('region', { name: 'Your starting hand' }).getByRole('img');
  expect(await startingCards.evaluateAll((cards) => cards.map((card) => card.getAttribute('data-card-id')))).toEqual(openingCards);
  const trick = dialog.getByRole('list', { name: 'Trick 1 plays in order' });
  await expect(trick.getByRole('img')).toHaveCount(4);
  await expect(trick).toContainText(catalog['council-t'].name);
  const yourPlay = trick.getByRole('listitem').filter({ has: page.getByText('You', { exact: true }) });
  await expect(yourPlay.locator('[data-move-grade]')).toHaveText(previewGrades[0][1]!);
  await expect(trick.locator('[data-move-grade]')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Trick 1', exact: true }).click();
  await expect(standings.getByRole('columnheader', { name: 'Before Trick 1' })).toBeVisible();
  expect((await scores()).map(([, , before]) => before)).toEqual([0, 0, 0, 0]);
  const choices = dialog.locator('.round-review__cards--graded');
  await expect(choices.locator('[data-chosen] [data-card-id]')).toHaveAttribute('data-card-id', played!);
  for (const [id, grade] of previewGrades) {
    await expect(choices.locator('li').filter({ has: page.locator(`[data-card-id="${id}"]`) })
      .locator('[data-move-grade]')).toHaveText(grade!);
  }
  const gradeOrder = ['Brilliant', 'Textbook', 'Inaccuracy', 'Mistake', 'Blunder'];
  const cardOrder = await choices.locator('li').evaluateAll((items, grades) => items.map((item) => {
    const grade = item.querySelector('[data-move-grade]')?.textContent;
    return grade ? grades.indexOf(grade) : grades.length;
  }), gradeOrder);
  expect(cardOrder).toEqual([...cardOrder].sort((left, right) => left - right));
  await expect(choices.locator('[data-move-grade]').first())
    .toHaveAttribute('title', /top choice|narrow edge|confirmed|only legal move/i);

  await dialog.getByRole('combobox', { name: 'Move to review' }).selectOption({ label: 'Bid · 2' });
  const bidOptions = dialog.getByRole('list', { name: 'Bid options' });
  const bidGrades = bidOptions.locator('[data-move-grade]');
  await expect(bidGrades).toHaveCount(8);
  const bidOrder = (await bidGrades.allTextContents()).map((grade) => gradeOrder.indexOf(grade));
  expect(bidOrder).toEqual([...bidOrder].sort((left, right) => left - right));
  await expect(bidOptions.locator('[data-chosen]')).toContainText('Bid 2');
  expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByRole('button', { name: 'Close round review' }).click();
  await expect(review).toBeFocused();

  await suggestor.click();
  await analyzer.click();
  await driveUntilPhase(page, 'round-result');
  await review.click();
  await expect(dialog.locator('.round-review__trick')).toHaveCount(7);
  await expect(dialog.locator('.round-review__plays [data-move-grade]')).toHaveCount(7, { timeout: 15_000 });
  await dialog.getByRole('button', { name: 'Close round review' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await reachHumanPhase(page, 'bidding');
  await page.reload();
  await openAISetup(page);
  await page.getByRole('button', { name: 'Continue Game' }).click();
  await analyzer.click();
  await review.click();
  await expect(dialog.getByRole('combobox', { name: 'Round' })).toHaveValue('2');
  await dialog.getByRole('combobox', { name: 'Round' }).selectOption('1');
  await expect(dialog.locator('.round-review__trick')).toHaveCount(7);
  await expect(startingCards).toHaveCount(7);
  await dialog.getByRole('button', { name: 'Trick 2', exact: true }).click();
  await expect(standings.getByRole('columnheader', { name: 'Before Trick 2' })).toBeVisible();
  expect((await scores()).reduce((total, [, tricks]) => total + tricks, 0)).toBe(7);
  expect((await scores()).reduce((total, [, , before]) => total + before, 0)).toBe(1);
  await dialog.getByRole('button', { name: 'Trick 1', exact: true }).click();
  await expect(choices.locator('[data-chosen] [data-move-grade]')).toHaveText(previewGrades[0][1]!);
});

test('selects a Hard model, resumes a seven-card deal and reveals bids together', async ({page},testInfo) => {
  await openFresh(page,SEED_PATH);
  await page.getByRole('radio', { name: '1 → 15' }).check();
  await page.getByRole('button',{name:'Hard',exact:true}).click();
  const picker=page.getByRole('combobox',{name:'Opponent model'});
  await expect(picker).toHaveValue(leaders[0].name);
  await expect(picker.locator('option')).toHaveCount(leaders.length);
  await expect(picker.locator('option').nth(0)).toHaveText('Katakuri 🔥🔥🔥🔥🔥');
  await expect(picker.locator('option').nth(1)).toHaveText('Isagi 🔥🔥🔥🔥🔥');
  await expect(picker.locator('option').nth(2)).toHaveText('Komugi 🔥🔥🔥🔥🔥');
  await expect(picker.locator('option').nth(3)).toHaveText('Meruem 🔥🔥🔥🔥🔥');
  await expect(picker.locator('option').nth(4)).toHaveText('Darwin II 🔥🔥🔥🔥');
  await expect(picker.locator('option').nth(5)).toHaveText('Hiruzen 🔥🔥🔥🔥');
  await picker.selectOption('council-t');
  await expectNoDocumentOverflow(page);
  await screenshot(page, 'hard-model-'+testInfo.project.name+'.png');
  await picker.selectOption(leaders.at(-1)!.name);
  await page.getByRole('button',{name:'Start Hard match'}).click();
  await reachHumanPhase(page,'bidding');
  await expect(page.locator('.human-hand [data-card-id]')).toHaveCount(7);
  await expect(page.locator('.bid-panel button')).toHaveCount(8);
  await expect(page.locator('.opponent-seats .seat-table-stats small').filter({hasText:'Bid'})).toHaveCount(0);
  await page.reload();
  await openAISetup(page);
  await page.getByRole('button',{name:'Continue Game'}).click();
  await reachHumanPhase(page,'playing');
  await expect(page.locator('.opponent-seats .seat-table-stats small').filter({hasText:'Bid'})).toHaveCount(3);
  await page.getByRole('button',{name:'Score Sheet'}).click();
  await expect(page.getByText('Hard · ' + leaders.at(-1)!.label)).toBeVisible();
});


test('plays a seeded Easy match through all 15 rounds and final standings', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop match coverage');

  await openFresh(page, SEED_PATH);
  await screenshot(page, 'home-desktop.png');
  await page.getByRole('radio', { name: '1 → 15' }).check();
  await page.getByRole('button', { name: 'Easy' }).click();
  await waitForHumanDecision(page);
  await screenshot(page, 'round-table-desktop.png');

  let sawRound15Result = false;
  let capturedRoundResult = false;

  for (let transition = 0; transition < MAX_GAME_TRANSITIONS; transition += 1) {
    const snapshot = await readGameSnapshot(page);

    if (snapshot.phase === 'match-result') {
      break;
    }

    if (snapshot.phase === 'round-result') {
      await expect(page.getByRole('heading', { name: `Round ${snapshot.round} complete` })).toBeVisible();
      if (!capturedRoundResult) {
        capturedRoundResult = true;
        await screenshot(page, 'round-result-desktop.png');
      }
      if (snapshot.round === 15) {
        sawRound15Result = true;
      }

      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await waitForGameChange(page, snapshot.signature);
      continue;
    }

    if (isHumanDecision(snapshot)) {
      await chooseFirstHumanAction(page, snapshot);
      continue;
    }

    await waitForGameChange(page, snapshot.signature);
  }

  expect(sawRound15Result, 'the browser surfaced the round 15 summary').toBe(true);
  await expect(gameState(page)).toHaveAttribute('data-phase', 'match-result');
  await expect(page.getByRole('heading', { name: 'Match complete' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Final standings' }).getByRole('listitem')).toHaveCount(4);
  await screenshot(page, 'match-result-desktop.png');

  await page.getByRole('button', { name: 'Score Sheet' }).click();
  const scoreDialog = page.getByRole('dialog', { name: 'Score sheet' });
  await expect(scoreDialog).toBeVisible();
  await expect(scoreDialog.locator('tbody')).toHaveCount(15);
});

test('plays a persisted Medium match through all 15 rounds', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop mode coverage');

  await openFresh(page, SEED_PATH);
  await page.getByRole('radio', { name: '1 → 15' }).check();
  await page.getByRole('button', { name: 'Medium' }).click();
  await page.getByRole('combobox', { name: 'Opponent model' }).selectOption('stat-256');
  await page.getByRole('button', { name: 'Start Medium match' }).click();
  await waitForHumanDecision(page);

  const difficulty = await page.evaluate(() => {
    const value = localStorage.getItem('wizard-card-game/save-v1');
    return value === null ? null : (JSON.parse(value) as { difficulty?: unknown }).difficulty;
  });
  expect(difficulty).toBe('medium');

  for (let transition = 0; transition < MAX_GAME_TRANSITIONS; transition += 1) {
    const snapshot = await readGameSnapshot(page);
    if (snapshot.phase === 'match-result') break;
    if (snapshot.phase === 'round-result') {
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await waitForGameChange(page, snapshot.signature);
    } else if (isHumanDecision(snapshot)) {
      await chooseFirstHumanAction(page, snapshot);
    } else {
      await waitForGameChange(page, snapshot.signature);
    }
  }

  await expect(gameState(page)).toHaveAttribute('data-phase', 'match-result');
  await expect(page.getByRole('heading', { name: 'Match complete' })).toBeVisible();
});

test('arranges four enlarged player-owned trick slots as a cross', async ({ page }) => {
  await openFresh(page, SEED_PATH);
  await page.getByRole('button', { name: 'Easy' }).click();
  await waitForHumanDecision(page);

  const centers = await page.locator('[data-trick-player]').evaluateAll((slots) =>
    Object.fromEntries(slots.map((slot) => {
      const rect = slot.getBoundingClientRect();
      return [slot.getAttribute('data-trick-player'), {
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
      }];
    })),
  ) as Record<'human' | 'ember' | 'rowan' | 'mira', { x: number; y: number }>;

  expect(Object.keys(centers)).toHaveLength(4);
  expect(centers.rowan.y).toBeLessThan(centers.ember.y);
  expect(centers.rowan.y).toBeLessThan(centers.mira.y);
  expect(centers.ember.x).toBeLessThan(centers.rowan.x);
  expect(centers.mira.x).toBeGreaterThan(centers.rowan.x);
  expect(centers.human.y).toBeGreaterThan(centers.ember.y);
  expect(centers.human.y).toBeGreaterThan(centers.mira.y);

  const [slotSize, faceUpWidth] = await Promise.all([
    page.locator('.trick-play__empty').first().evaluate((slot) => {
      const rect = slot.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }),
    page.locator('.face-up-card .playing-card').evaluate((card) => card.getBoundingClientRect().width),
  ]);

  expect(slotSize.width).toBeGreaterThanOrEqual(faceUpWidth * 1.8);
  expect(slotSize.height).toBeGreaterThanOrEqual(slotSize.width * 1.39);
});

test('withholds bids until the human bids and then parks the reveal in the upper-left', async ({ page }) => {
  await openFresh(page, SEED_PATH);
  await page.getByRole('button', { name: 'Easy' }).click();
  const bidding = await reachHumanPhase(page, 'bidding');

  const stats = page.locator('.seat-table-stats');
  await expect(stats).toHaveCount(4);
  for (const text of await stats.allTextContents()) {
    expect(text).not.toContain('Bid');
    expect(text).toContain('Tricks');
  }

  await page.getByRole('button', { name: /^Bid \d+$/ }).first().click();
  await waitForGameChange(page, bidding.signature);
  await expect(page.getByLabel('You round stats')).toContainText('Bid');
  await reachHumanPhase(page, 'playing');

  const reveal = page.locator('.face-up-card--table-corner');
  await expect(reveal).toBeVisible();
  const tableBox = await page.locator('.game-table').boundingBox();
  expect(tableBox).not.toBeNull();
  if (tableBox !== null) {
    await expect.poll(async () => {
      const revealBox = await reveal.boundingBox();
      return revealBox === null ? Number.POSITIVE_INFINITY : revealBox.x + revealBox.width / 2;
    }).toBeLessThan(tableBox.x + tableBox.width / 3);
    const revealBox = await reveal.boundingBox();
    expect(revealBox).not.toBeNull();
    if (revealBox !== null) {
      expect(revealBox.y + revealBox.height / 2).toBeLessThan(tableBox.y + tableBox.height / 3);
    }
  }
});

test('keeps dealer face-up cards clear of bid and trick counters', async ({ page }) => {
  for (const seed of [4, 12]) {
    await openFresh(page, `/?seed=${seed}`);
    await page.getByRole('button', { name: 'Easy' }).click();
    const reveal = page.locator('.face-up-card');
    await expect(reveal).toBeVisible();

    const dealerRevealOverlap = await reveal.evaluate((card) => {
      const cardBox = card.getBoundingClientRect();
      return Array.from(document.querySelectorAll<HTMLElement>('.seat-table-stats')).some((stats) => {
        const statsBox = stats.getBoundingClientRect();
        return (
          cardBox.left < statsBox.right &&
          cardBox.right > statsBox.left &&
          cardBox.top < statsBox.bottom &&
          cardBox.bottom > statsBox.top
        );
      });
    });

    expect(dealerRevealOverlap, `seed ${seed}`).toBe(false);
  }
});

test('keeps human hand cards full-color while choosing a bid', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop hand-size coverage');

  await openFresh(page, SEED_PATH);
  await page.getByRole('button', { name: 'Easy' }).click();
  await reachHumanPhase(page, 'bidding');

  const card = page.locator('.human-hand .playing-card').first();
  await expect(card).toBeDisabled();
  const presentation = await card.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      width: element.getBoundingClientRect().width,
      opacity: style.opacity,
      filter: style.filter,
    };
  });
  const tableCardWidth = await page
    .locator('.face-up-card .playing-card')
    .evaluate((element) => element.getBoundingClientRect().width);

  expect(presentation.width).toBeGreaterThanOrEqual(tableCardWidth * 1.25);
  expect(presentation.opacity).toBe('1');
  expect(presentation.filter).toBe('none');
});

test('uses a thick purple highlight for trump cards in the human hand', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop trump styling coverage');

  await openFresh(page, SEED_PATH); // Ten of spades up, three of spades in hand.
  await page.getByRole('button', { name: 'Easy' }).click();
  await reachHumanPhase(page, 'bidding');

  const trump = page.locator('.human-hand .playing-card--trump').first();
  await expect(trump).toBeVisible();
  const presentation = await trump.evaluate((element) => {
    const style = getComputedStyle(element);
    return { borderWidth: style.borderTopWidth, borderColor: style.borderTopColor, boxShadow: style.boxShadow };
  });

  expect(Number.parseFloat(presentation.borderWidth)).toBeGreaterThanOrEqual(3);
  expect(presentation.borderColor).toBe('rgb(155, 89, 182)');
  expect(presentation.boxShadow).toContain('155, 89, 182');
});

test.describe('normal-motion resume flows', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('resumes the exact saved state from a human bidding turn', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop resume coverage');

    await openFresh(page, SEED_PATH);
    await page.getByRole('button', { name: 'Easy' }).click();
    const bidding = await reachHumanPhase(page, 'bidding');
    const saved = await captureAuthoritativeView(page);

    await page.reload();
    await openAISetup(page);
    await expect(page.getByRole('button', { name: 'Continue Game' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue Game' }).click();

    await expect.poll(() => captureAuthoritativeView(page)).toEqual(saved);
    await page.getByRole('button', { name: /^Bid \d+$/ }).first().click();
    await waitForGameChange(page, bidding.signature);
  });

  test('resumes a partial trick exactly and continues play', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop resume coverage');

    await openFresh(page, SEED_PATH);
    await page.getByRole('button', { name: 'Easy' }).click();
    let playing = await reachHumanPhase(page, 'playing');

    if ((await currentTrickCards(page).count()) === 0) {
      await page.getByTestId('legal-card').first().click();
      await expect(currentTrickCards(page)).not.toHaveCount(0);
      playing = await readGameSnapshot(page);
    }

    expect(playing.phase).toBe('playing');
    expect(await currentTrickCards(page).count()).toBeGreaterThan(0);
    const saved = await captureAuthoritativeView(page);

    await page.reload();
    await openAISetup(page);
    await expect(page.getByRole('button', { name: 'Continue Game' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue Game' }).click();

    await expect.poll(() => captureAuthoritativeView(page)).toEqual(saved);
    const resumed = await readGameSnapshot(page);
    expect(resumed.activePlayer).toBe('human');
    await page.getByTestId('legal-card').first().click();
    await waitForGameChange(page, resumed.signature);
  });
});

test('uses native modal dialogs with focus containment, restoration, and described consequences', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop dialog coverage');

  await openFresh(page, SEED_PATH);
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await page.getByRole('button', { name: 'Read the Rules' }).click();
  const rulesDialog = page.getByRole('dialog', { name: 'How to play Wizard' });
  await expectNativeModal(rulesDialog);
  await expect(page.getByRole('button', { name: 'Close rules' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Close rules' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(rulesDialog).toBeHidden();
  await expect(menu).toBeFocused();

  await page.getByRole('button', { name: 'Easy' }).click();
  await waitForHumanDecision(page);
  await page.reload();
  await openAISetup(page);
  await expect(page.getByRole('button', { name: 'Continue Game' })).toBeVisible();

  const easyButton = page.getByRole('button', { name: 'Easy' });
  await easyButton.click();
  const savedGameDialog = page.getByRole('dialog', { name: 'Start a new game?' });
  await expectNativeModal(savedGameDialog);
  await expectDialogDescription(savedGameDialog, 'Your saved match will be replaced.');
  await expect(savedGameDialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(savedGameDialog.getByRole('button', { name: 'Start New Game' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(savedGameDialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(savedGameDialog).toBeHidden();
  await expect(easyButton).toBeFocused();

  await page.getByRole('button', { name: 'Continue Game' }).click();
  const beforeAction = await waitForHumanDecision(page);
  await chooseFirstHumanAction(page, beforeAction);
  const beforeRestart = await readGameSnapshot(page);

  await page.getByRole('button', { name: 'Restart' }).click();
  const restartDialog = page.getByRole('dialog', { name: 'Restart match?' });
  await expectNativeModal(restartDialog);
  await expectDialogDescription(
    restartDialog,
    'Your current unfinished match will be lost and replaced with a new match.',
  );
  await expect(restartDialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(page.locator('dialog:modal')).toHaveCount(1);
  await restartDialog.getByRole('button', { name: 'Restart Match' }).click();
  await waitForGameChange(page, beforeRestart.signature);
  await expect(gameState(page)).toHaveAttribute('data-round', '1');

  await page.getByRole('button', { name: 'Return Home' }).click();
  const homeDialog = page.getByRole('dialog', { name: 'Return home?' });
  await expectNativeModal(homeDialog);
  await expectDialogDescription(
    homeDialog,
    'Your unfinished match will be abandoned and its saved progress removed.',
  );
  await homeDialog.getByRole('button', { name: 'Return Home and Abandon Match' }).click();
  await expect(page.getByRole('heading', { name: 'Wizard' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue Game' })).toHaveCount(0);
});

test('reduces representative motion to near zero while gameplay advances', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop motion coverage');

  await openFresh(page, SEED_PATH);
  await page.getByRole('button', { name: 'Easy' }).click();
  const before = await waitForHumanDecision(page);
  const durations = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('.human-hand .playing-card');
    const seat = document.querySelector<HTMLElement>('.player-seat--active');
    if (card === null || seat === null) {
      return null;
    }
    const styles = [getComputedStyle(card), getComputedStyle(seat)];
    return styles.flatMap((style) => [style.animationDuration, style.transitionDuration]);
  });

  expect(durations).not.toBeNull();
  for (const durationList of durations ?? []) {
    for (const duration of durationList.split(',')) {
      expect(cssDurationMilliseconds(duration.trim())).toBeLessThanOrEqual(0.1);
    }
  }

  await chooseFirstHumanAction(page, before);
  await waitForGameChange(page, before.signature);
});

test('keeps the critical mobile flow contained with usable controls at 390px and 320px', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'mobile layout coverage');

  await openFresh(page, SEED_PATH);
  await expectNoDocumentOverflow(page);
  const hardButton = page.getByRole('button', {name:'Hard',exact:true});
  await hardButton.click();
  await expect(page.getByRole('combobox')).toBeFocused();
  await expectNoDocumentOverflow(page);
  await page.getByRole('button',{name:'Cancel'}).click();
  await expect(hardButton).toBeFocused();
  await expectMinimumControlSize(page);

  await page.getByRole('radio', { name: '1 → 15' }).check();
  await page.getByRole('button', { name: 'Easy' }).click();
  await reachHumanPhase(page, 'playing');
  await expectNoDocumentOverflow(page);
  await expectGameTableFitsViewport(page);
  await expectContained(page.locator('.game-table'));
  await expectHandFitsViewport(page.locator('.human-hand'));
  for (const seatName of ['You', 'Ember', 'Rowan', 'Mira']) {
    await expectContained(page.getByRole('region', { name: `${seatName} seat` }));
  }
  await screenshot(page, 'round-table-mobile-390.png');

  const beforeCard = await readGameSnapshot(page);
  await page.getByTestId('legal-card').first().click();
  await waitForGameChange(page, beforeCard.signature);
  await driveUntilPhase(page, 'round-result');
  await expect(page.getByRole('heading', { name: 'Round 1 complete' })).toBeVisible();
  await expectNoDocumentOverflow(page);
  await expectContained(page.locator('.round-summary'));

  await page.setViewportSize({ width: 320, height: 844 });
  await expectNoDocumentOverflow(page);
  await expectContained(page.locator('.round-summary'));

  const firstRoundResult = await readGameSnapshot(page);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await waitForGameChange(page, firstRoundResult.signature);
  const activeAt320 = await reachHumanPlayingRound(page, 15);
  const handAt320 = page.locator('.human-hand');
  await expectNoDocumentOverflow(page);
  await expectGameTableFitsViewport(page);
  await expectContained(page.locator('.game-table'));
  await expectContained(handAt320);
  await expectHandFitsViewport(handAt320);
  for (const seatName of ['You', 'Ember', 'Rowan', 'Mira']) {
    await expectContained(page.getByRole('region', { name: `${seatName} seat` }));
  }

  await page.getByTestId('legal-card').first().click();
  await waitForGameChange(page, activeAt320.signature);

  await page.goto(SEED_PATH);
  await expect(page.getByRole('heading', { name: 'Wizard' })).toBeVisible();
  await expectNoDocumentOverflow(page);
  await expectMinimumControlSize(page);
  await expectContained(page.locator('.home-screen__panel'));
});

test('keeps all 15 cards and decisions on screen through resizing and rotation', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'resizes one live match across viewports');

  await openFresh(page, SEED_PATH);
  await page.getByRole('radio', { name: '1 → 15' }).check();
  await page.getByRole('button', { name: 'Easy' }).click();
  await reachHumanPlayingRound(page, 14);
  await driveUntilPhase(page, 'round-result');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  for (const phase of ['bidding', 'playing'] as const) {
    const turn = await reachHumanPhase(page, phase);
    await expect(page.locator('.human-hand [data-card-id]')).toHaveCount(15);
    if (phase === 'bidding') await expect(page.locator('.bid-panel button')).toHaveCount(16);

    for (const [width, height] of [
      [320, 480], [390, 664], [844, 390], [768, 1024], [1024, 768], [1280, 600], [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => tableLayoutIssues(page), { message: `${phase} at ${width}×${height}` }).toEqual([]);
      await expectNoDocumentOverflow(page);
      await expectGameTableFitsViewport(page);
      await expectHandFitsViewport(page.locator('.human-hand'));
    }
    await chooseFirstHumanAction(page, turn);
  }
});

// Measure the contents as well as the page. Clipped or overlapping cards
// can otherwise pass a test based on scrollHeight and scrollWidth alone.
async function tableLayoutIssues(page: Page): Promise<string[]> {
  return page.locator(
    '.player-seat, .trick-play, .face-up-card, .game-menu button, .decision-button, .human-hand button, .move-help',
  ).evaluateAll((elements) => {
    const issues: string[] = [];
    const bounds = elements.map((element) => element.getBoundingClientRect());
    bounds.forEach((box, index) => {
      const element = elements[index];
      if (box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5 ||
          box.width < 1 || box.height < 1) {
        issues.push(`Outside viewport: ${element.className}`);
      }
      if (element.matches('.human-hand button') && (box.width < 28 || box.height < 38)) {
        issues.push('Card too small');
      }
      for (let other = 0; other < index; other++) {
        const b = bounds[other];
        if (Math.min(box.right, b.right) > Math.max(box.left, b.left) + 1 &&
            Math.min(box.bottom, b.bottom) > Math.max(box.top, b.top) + 1) {
          issues.push(`${element.className} overlaps ${elements[other].className}`);
        }
      }
    });
    return issues;
  });
}

test('builds production assets beneath the GitHub Pages base', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'single production build assertion');

  execFileSync('npm', ['run', 'build'], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'pipe',
  });

  const html = readFileSync(path.join(process.cwd(), 'dist', 'index.html'), 'utf8');
  const assets = Array.from(
    html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g),
    (match) => match[1],
  );
  expect(assets.length).toBeGreaterThanOrEqual(2);

  for (const asset of assets) {
    expect(asset).toMatch(/^\/wizard-card-game\//);
    const relativeAsset = asset.slice('/wizard-card-game/'.length);
    expect(existsSync(path.join(process.cwd(), 'dist', relativeAsset))).toBe(true);
  }
});

async function openFresh(page: Page, pathName: string): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(pathName);
  await expect(page.getByRole('heading', { name: 'Wizard' })).toBeVisible();
  await openAISetup(page);
}

async function openAISetup(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Play vs AI' }).click();
  await expect(page.getByRole('heading', { name: 'Play vs AI' })).toBeVisible();
}

function gameState(page: Page): Locator {
  return page.getByTestId('game-state');
}

function currentTrickCards(page: Page): Locator {
  return page.locator('.trick-area__plays [data-card-id]');
}

async function readGameSnapshot(page: Page): Promise<GameSnapshot> {
  await expect(gameState(page)).toBeVisible();
  return gameState(page).evaluate((main) => {
    const phase = main.getAttribute('data-phase') ?? '';
    const roundText = main.getAttribute('data-round') ?? '';
    const activePlayer = main.getAttribute('data-active-player') ?? '';
    const publicState = {
      phase,
      round: roundText,
      activePlayer,
      prompt: main.querySelector('[role="status"]')?.textContent ?? '',
      seats: Array.from(main.querySelectorAll('[data-seat]'), (seat) => seat.textContent ?? ''),
      humanCards: Array.from(
        main.querySelectorAll('.human-hand [data-card-id]'),
        (card) => `${card.getAttribute('data-card-id')}:${card.hasAttribute('disabled')}`,
      ),
      trickCards: Array.from(
        main.querySelectorAll('.trick-area__plays [data-card-id]'),
        (card) => card.getAttribute('data-card-id') ?? '',
      ),
    };

    return {
      phase,
      round: Number(roundText),
      activePlayer,
      signature: JSON.stringify(publicState),
    };
  });
}

async function captureAuthoritativeView(page: Page): Promise<AuthoritativeView> {
  await expect(gameState(page)).toBeVisible();
  return gameState(page).evaluate((main) => ({
    phase: main.getAttribute('data-phase') ?? '',
    round: main.getAttribute('data-round') ?? '',
    activePlayer: main.getAttribute('data-active-player') ?? '',
    prompt: main.querySelector('[role="status"]')?.textContent?.trim() ?? '',
    seats: Array.from(main.querySelectorAll('[data-seat]'), (seat) => seat.textContent?.trim() ?? ''),
    humanCards: Array.from(
      main.querySelectorAll<HTMLButtonElement>('.human-hand [data-card-id]'),
      (card) => `${card.dataset.cardId}:${card.getAttribute('aria-label')}:${card.disabled}`,
    ),
    trickCards: Array.from(
      main.querySelectorAll('.trick-area__plays [data-card-id]'),
      (card) => `${card.getAttribute('data-card-id')}:${card.getAttribute('aria-label')}`,
    ),
  }));
}

async function waitForGameChange(page: Page, priorSignature: string): Promise<void> {
  await expect.poll(async () => (await readGameSnapshot(page)).signature, {
    message: 'the public game view should advance',
    timeout: 10_000,
  }).not.toBe(priorSignature);
}

async function waitForHumanDecision(page: Page): Promise<GameSnapshot> {
  for (let transition = 0; transition < 80; transition += 1) {
    const snapshot = await readGameSnapshot(page);
    if (
      snapshot.activePlayer === 'human' &&
      ['choose-trump', 'bidding', 'playing'].includes(snapshot.phase)
    ) {
      return snapshot;
    }
    await waitForGameChange(page, snapshot.signature);
  }

  throw new Error('The game did not reach a human decision within 80 public transitions.');
}

async function reachHumanPhase(page: Page, targetPhase: 'bidding' | 'playing'): Promise<GameSnapshot> {
  for (let transition = 0; transition < 120; transition += 1) {
    const snapshot = await waitForHumanDecision(page);
    if (snapshot.phase === targetPhase) {
      return snapshot;
    }
    await chooseFirstHumanAction(page, snapshot);
  }

  throw new Error(`The game did not reach a human ${targetPhase} turn.`);
}

async function chooseFirstHumanAction(page: Page, snapshot: GameSnapshot): Promise<void> {
  let action: Locator;
  if (snapshot.phase === 'choose-trump') {
    action = page.getByRole('group', { name: 'Choose trump' }).getByRole('button').first();
  } else if (snapshot.phase === 'bidding') {
    action = page.getByRole('button', { name: /^Bid \d+$/ }).first();
  } else if (snapshot.phase === 'playing') {
    action = page.getByTestId('legal-card').first();
  } else {
    throw new Error(`Unsupported human decision phase: ${snapshot.phase}`);
  }

  await expect(action).toBeEnabled();
  await action.click();
  await waitForGameChange(page, snapshot.signature);
}

function isHumanDecision(snapshot: GameSnapshot): boolean {
  return (
    snapshot.activePlayer === 'human' &&
    ['choose-trump', 'bidding', 'playing'].includes(snapshot.phase)
  );
}

async function driveUntilPhase(page: Page, targetPhase: string): Promise<GameSnapshot> {
  for (let transition = 0; transition < MAX_GAME_TRANSITIONS; transition += 1) {
    const snapshot = await readGameSnapshot(page);
    if (snapshot.phase === targetPhase) {
      return snapshot;
    }
    if (isHumanDecision(snapshot)) {
      await chooseFirstHumanAction(page, snapshot);
    } else {
      await waitForGameChange(page, snapshot.signature);
    }
  }

  throw new Error(`The game did not reach ${targetPhase} within the transition cap.`);
}

async function reachHumanPlayingRound(page: Page, minimumRound: number): Promise<GameSnapshot> {
  for (let transition = 0; transition < MAX_GAME_TRANSITIONS; transition += 1) {
    const snapshot = await readGameSnapshot(page);
    if (
      snapshot.round >= minimumRound &&
      snapshot.phase === 'playing' &&
      snapshot.activePlayer === 'human'
    ) {
      return snapshot;
    }
    if (snapshot.phase === 'round-result') {
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await waitForGameChange(page, snapshot.signature);
    } else if (isHumanDecision(snapshot)) {
      await chooseFirstHumanAction(page, snapshot);
    } else {
      await waitForGameChange(page, snapshot.signature);
    }
  }

  throw new Error(`The game did not reach a human playing turn at round ${minimumRound} or later.`);
}

async function expectNativeModal(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveJSProperty('open', true);
  await expect(dialog).not.toHaveAttribute('data-fallback');
  expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
}

async function expectDialogDescription(dialog: Locator, expected: string): Promise<void> {
  const descriptionId = await dialog.getAttribute('aria-describedby');
  expect(descriptionId).toBeTruthy();
  await expect(dialog.locator(`#${descriptionId}`)).toHaveText(expected);
}

async function expectNoDocumentOverflow(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  )).toBe(true);
}

async function expectMinimumControlSize(page: Page): Promise<void> {
  const undersized = await page.locator('button:visible').evaluateAll((buttons) =>
    buttons
      .map((button) => {
        const rect = button.getBoundingClientRect();
        return { name: button.getAttribute('aria-label') ?? button.textContent?.trim(), width: rect.width, height: rect.height };
      })
      .filter(({ width, height }) => width < 44 || height < 44),
  );
  expect(undersized, 'visible controls smaller than 44px').toEqual([]);
}

async function expectContained(locator: Locator): Promise<void> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) {
    return;
  }
  const viewportWidth = await locator.page().evaluate(() => document.documentElement.clientWidth);
  expect(box.x).toBeGreaterThanOrEqual(-0.5);
  expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth + 0.5);
}

async function expectHandFitsViewport(locator: Locator): Promise<void> {
  const dimensions = await locator.evaluate((element) => ({
    clientWidth: element.clientWidth,
    overflowX: getComputedStyle(element).overflowX,
    scrollWidth: element.scrollWidth,
  }));
  expect(dimensions.overflowX).not.toBe('auto');
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
}

async function expectGameTableFitsViewport(page: Page): Promise<void> {
  const dimensions = await page.locator('.game-table').evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      bottom: rect.bottom,
      scrollHeight: document.documentElement.scrollHeight,
      viewportHeight: document.documentElement.clientHeight,
      top: rect.top,
    };
  });
  expect(dimensions.top).toBeGreaterThanOrEqual(-0.5);
  expect(dimensions.bottom).toBeLessThanOrEqual(dimensions.viewportHeight + 0.5);
  expect(dimensions.scrollHeight).toBeLessThanOrEqual(dimensions.viewportHeight);
}

async function supabaseRequest(
  page: Page,
  pathName: string,
  init: { readonly method: 'POST' | 'PATCH'; readonly body: unknown } | undefined = undefined,
): Promise<{ readonly status: number; readonly data: unknown }> {
  // API assertions include intentional rejections. Keep them out of the browser
  // console so any error from the application itself still fails the test.
  const accessToken = await page.evaluate(() => {
    const authKey = Object.keys(localStorage).find((key) => key.startsWith('sb-') && key.endsWith('-auth-token'));
    const storedSession = authKey === undefined ? null : localStorage.getItem(authKey);
    return storedSession === null
      ? null
      : (JSON.parse(storedSession) as { access_token?: string }).access_token;
  });
  if (!accessToken) throw new Error('No Supabase player session was found.');
  const url = process.env.VITE_TEST_SUPABASE_URL || SUPABASE_URL;
  const response = await page.request.fetch(`${url}${pathName}`, {
    method: init?.method ?? 'GET',
    headers: {
      apikey: process.env.VITE_TEST_SUPABASE_KEY || SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
    data: init?.body,
  });
  const text = await response.text();
  return { status: response.status(), data: text === '' ? null : JSON.parse(text) };
}

function cssDurationMilliseconds(duration: string): number {
  if (duration.endsWith('ms')) {
    return Number.parseFloat(duration);
  }
  if (duration.endsWith('s')) {
    return Number.parseFloat(duration) * 1_000;
  }
  return Number.POSITIVE_INFINITY;
}

async function screenshot(page: Page, name: string): Promise<void> {
  await page.screenshot({
    path: path.join(VISUAL_REVIEW_DIR, name),
    fullPage: true,
    animations: 'disabled',
  });
}
