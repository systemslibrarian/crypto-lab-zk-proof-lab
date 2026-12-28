import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const program = (path: string): string =>
  readFileSync(new URL(`../python/${path}`, import.meta.url), 'utf8');

/* ---------- This lab ---------- */

const LAB = {
  kind: 'Forge',
  level: 'Advanced',
  kit: 'zk-proof-lab-python-kit.zip',
  reading: '#further-reading',
  readingItems: 3,
  define: 'def forge(oracle) -> list:',
  /** Programs that break a rule of the game, and words the error must contain. */
  misuse: [
    { body: 'return "123"', says: /must return a list with one response per round/ },
    { body: 'return oracle.info("u")', says: /info\(\) with nothing between the parentheses/ },
    { body: 'return [oracle.info() for _ in range(9)]', says: /at most 8 calls/ },
    { body: 'oracle.commit(4); return [["1", "2"]]', says: /takes one argument: your commitment u_t as decimal text/ },
    { body: 'oracle.commit("0x4"); return [["1", "2"]]', says: /digits 0 to 9 only, at most 617 of them/ },
    { body: 'return [[oracle.commit("4"), "0"] for _ in range(2)]', says: /Over budget: this game allows 1 oracle call/ },
    { body: 'oracle.commit("4"); return [["1", "2"], ["3", "4"]]', says: /This session has 1 round, so return a list of 1 response, but your list has 2/ },
    { body: 'oracle.commit("4"); return [[oracle.info()["q"], "0"]]', says: /z_alpha must be a whole number from 0 to q - 1\. Reduce it with % q/ },
  ],
};

/**
 * The control forgets the nonce: it reads z = c·secret from one recorded session. Its α and β are then wrong in every
 * game, so the verifier refuses its round with certainty. The starter answers zeros and never passes either.
 */
const EXERCISES = [
  {
    id: 'zk-reused-nonce',
    starter: program('starters/reused_nonce.py'),
    solution: program('solutions/reused_nonce.py'),
    control: program('solutions/reused_nonce.py')
      .replace('dz_alpha = int(first["z_alpha"]) - int(second["z_alpha"])', 'dz_alpha = int(first["z_alpha"])')
      .replace('dz_beta = int(first["z_beta"]) - int(second["z_beta"])', 'dz_beta = int(first["z_beta"])')
      .replace('dc = c1 - c2', 'dc = c1'),
    controlSays: 'The verifier refused round 1',
  },
];

/** In the second exercise the worked program wins only at the predicted rate, so the shared loop does not fit it. */
const ONE_BIT = {
  id: 'zk-one-bit-challenge',
  starter: program('starters/one_bit_challenge.py'),
  solution: program('solutions/one_bit_challenge.py'),
  /** The prepared answer is replaced by new random numbers: no round can pass. */
  unprepared: program('solutions/one_bit_challenge.py').replace(
    'responses.append([str(z_alpha), str(z_beta)])',
    'responses.append([str(secrets.randbelow(q)), str(secrets.randbelow(q))])',
  ),
};

/** The page header stays at the top of the window, so the panel must start below it, near the top. */
async function expectLanding(page: Page): Promise<void> {
  const space = () => page.evaluate(() =>
    document.querySelector('#challenge')!.getBoundingClientRect().top
      - document.querySelector('.cl-topbar')!.getBoundingClientRect().bottom);
  await expect.poll(space).toBeLessThan(60);
  expect(await space()).toBeGreaterThanOrEqual(0);
}

test.describe('Python Challenge in this lab', () => {
  test.describe.configure({ timeout: 300_000 });

  test('with one-bit challenges, a prover without the secret wins at the predicted rate', async ({ page }) => {
    expect(EXERCISES[0]!.control).not.toBe(EXERCISES[0]!.solution);
    expect(EXERCISES[0]!.control.match(/dz_alpha = int\(first\["z_alpha"\]\)\n/)).not.toBeNull();
    expect(ONE_BIT.unprepared).not.toBe(ONE_BIT.solution);

    await page.goto('./#challenge');
    await page.locator('#student-exercise').selectOption(ONE_BIT.id);
    await expect(page.locator('#student-code')).toHaveValue(ONE_BIT.starter);
    expect(ONE_BIT.starter).toContain(LAB.define);
    expect(await wins(page, ONE_BIT.starter)).toBe(0);
    await expect(page.locator('#student-trial')).toContainText('The verifier refused round');
    expect(await wins(page, ONE_BIT.unprepared)).toBe(0);
    await expect(page.locator('#student-trial')).toContainText('The verifier refused round 1');

    // Theory for 100 games: 12.5 wins. A correct page has 0 wins with probability 1.6e-6 and 30 or more
    // with probability 3.0e-6 (exact binomial sums for n = 100, p = 1/8).
    await page.locator('#student-prediction').fill('12.5');
    const won = await wins(page, ONE_BIT.solution, 100);
    expect(won).toBeGreaterThanOrEqual(1);
    expect(won).toBeLessThanOrEqual(29);
    await expect(page.locator('#student-comparison')).toContainText('Your predicted success: 12.50%');
    await expect(page.locator('#student-interval')).toContainText('Wilson 95% interval for success');

    await page.locator('#student-worked summary').click();
    await expect(page.locator('#student-worked-code')).toHaveText(ONE_BIT.solution);
    // After a wrong guess, responses that pass still exist (the unit tests count them), so the text may not deny it.
    await expect(page.locator('#student-reference-explanation')).toContainText('If not, you cannot find a response that saves the round');
    await expect(page.locator('#student-worked')).not.toContainText(/no response (can|would)/i);
    await expectError(page, `${LAB.define}\n    oracle.commit("4"); return [["1", "2"]]\n`, /This session has 3 rounds, so return a list of 3 responses, but your list has 1/);
    await expectError(page, `${LAB.define}\n    return [oracle.commit("4") for _ in range(4)]\n`, /Over budget: this game allows 3 oracle calls/);
  });

  test('the guess of the second exercise loses against a full-size challenge', async ({ page }) => {
    await page.goto('./#challenge');
    await expect(page.locator('#student-exercise')).toHaveValue(EXERCISES[0]!.id);
    expect(await wins(page, ONE_BIT.solution)).toBe(0);
    await expect(page.locator('#student-trial')).toContainText('The verifier refused round 1');
  });

  test('a big number sent as a Python int stops the run, and the long message wraps on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 380, height: 900 });
    await page.goto('./#challenge');
    await expect(page.locator('#student-card')).toContainText('Send every big number as decimal text with str().');
    await expectError(page, `${LAB.define}\n    oracle.commit(int(oracle.info()["p"]) - 1)\n    return [["1", "2"]]\n`, /The number \d{400}/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });

  test('the quick reference says that forge returns a list of decimal pairs', async ({ page }) => {
    await page.goto('./#challenge');
    const reference = page.locator('#student-python-reference');
    await reference.locator('summary').click();
    await expect(reference.locator('li').first()).toContainText('forge(oracle) returns a list with one response per round');
    await expect(reference).toContainText('Big numbers travel as decimal text');
    await expect(reference).not.toContainText('return m, t');
  });

  test('the exhibit strip ends with the Challenge, and every link lands below the page header', async ({ page, context }) => {
    await page.goto('.');
    // The exhibit strip ends with the Challenge. Its number is hidden from assistive technology, so the link is
    // named by its title alone.
    const last = page.locator('nav.exhibit-strip a.exhibit-strip-item').last();
    await expect(last).toHaveAccessibleName('Challenge');
    await expect(last.locator('.exhibit-strip-num')).toHaveText('09');
    await expect(last).toHaveAttribute('href', '#challenge');
    await last.click();
    await expect(page).toHaveURL(/#challenge$/);
    await expectLanding(page);

    await page.goto('./#challenge');
    await expectLanding(page);
    await page.locator('#student-share').click();
    const shared = await context.newPage();
    await shared.goto(await page.locator('#student-share-link').inputValue());
    await expect(shared).toHaveURL(/#share=/);
    await expectLanding(shared);
  });
});

/* ---------- The same in every lab ---------- */

const FIRST = EXERCISES[0]!;
const RUNTIME = { timeout: 120_000 };

/** Start a run and wait for that run, not an earlier one, to finish. */
async function run(page: Page, source: string, trials = 10): Promise<string> {
  const state = page.locator('#student-state');
  const previous = await state.getAttribute('data-run-id');
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(state).not.toHaveAttribute('data-run-id', previous ?? '', RUNTIME);
  await expect(state).toHaveAttribute('data-state', /^(complete|error)$/, RUNTIME);
  return (await state.getAttribute('data-state'))!;
}

async function wins(page: Page, source: string, trials = 10): Promise<number> {
  const state = await run(page, source, trials);
  expect(state, await page.locator('#student-state').innerText()).toBe('complete');
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

async function expectError(page: Page, source: string, says: string | RegExp): Promise<void> {
  expect(await run(page, source)).toBe('error');
  await expect(page.locator('#student-state')).toContainText(says);
  await expect(page.locator('#student-wins')).toHaveText('0');
}

test.describe('Python Challenge', () => {
  test.describe.configure({ timeout: 180_000 });

  test('the panel has the shared layout and loads no Python before the first run', async ({ page }) => {
    const runtimeRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) runtimeRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await page.locator('.challenge-callout a').click();
    await expect(page).toHaveURL(/#challenge$/);
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('#challenge h2').first()).toBeInViewport();
    await expect(page.locator('.challenge-kind')).toHaveText(LAB.kind);
    await expect(page.locator('.challenge-level')).toHaveText(LAB.level);
    // The panel stands after every exhibit and before the page's footer and its reading list.
    expect(await page.evaluate((reading) => {
      const panel = document.querySelector('#challenge')!;
      const before = (selector: string) =>
        Boolean(panel.compareDocumentPosition(document.querySelector(selector)!) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { count: document.querySelectorAll('#challenge').length, footer: before('footer'), reading: before(reading) };
    }, LAB.reading)).toEqual({ count: 1, footer: true, reading: true });
    // The reading list keeps every entry that it had. Later additions are welcome.
    expect(await page.locator(`${LAB.reading} li`).count()).toBeGreaterThanOrEqual(LAB.readingItems);
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);

    for (const exercise of EXERCISES) {
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      await expect(page.locator('#student-code')).toHaveValue(exercise.starter);
      expect(exercise.starter).toContain(LAB.define);
    }
    const kit = page.locator('#student-python-kit a');
    await expect(kit).toHaveAttribute('href', LAB.kit);
    const file = await page.request.get(new URL(LAB.kit, page.url()).href);
    expect(file.status()).toBe(200);
    expect((await file.body()).subarray(0, 2).toString()).toBe('PK');
    expect(runtimeRequests).toEqual([]);
  });

  test('earlier Challenge links open the same panel', async ({ page }) => {
    for (const anchor of ['student-adversary', 'attack-challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#challenge h2').first()).toBeInViewport();
    }
    await page.evaluate(() => { location.hash = '#attack-challenge'; });
    await expect(page).toHaveURL(/#challenge$/);
  });

  for (const exercise of EXERCISES) {
    test(`${exercise.id}: the solution wins every game, the starter and the control win none`, async ({ page }) => {
      await page.goto('./#challenge');
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      expect(await wins(page, exercise.starter)).toBe(0);
      expect(await wins(page, exercise.control)).toBe(0);
      await expect(page.locator('#student-trial')).toContainText(exercise.controlSays);
      expect(await wins(page, exercise.solution)).toBe(10);
      await expect(page.locator('#student-success')).toHaveText(/100/);

      // The solution on the page is the program that was just measured.
      await page.locator('#student-worked summary').click();
      await expect(page.locator('#student-worked-code')).toHaveText(exercise.solution);
      await page.locator('#student-load-worked').click();
      await expect(page.locator('#student-code')).toHaveValue(exercise.solution);
    });
  }

  test('a result stays until the program really changes, and every run is new', async ({ page }) => {
    await page.goto('./#challenge');
    const state = page.locator('#student-state');
    expect(await wins(page, FIRST.solution)).toBe(10);
    const first = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(state).toHaveAttribute('data-state', 'complete');
    await expect(state).toHaveAttribute('data-run-id', first);

    await page.locator('#student-code').fill(`${FIRST.solution}\n# a real change\n`);
    await expect(state).toHaveAttribute('data-state', 'retired');
    await expect(state).toContainText('Run again');

    await page.locator('#student-run').click();
    await expect(state).not.toHaveAttribute('data-run-id', first);
    const second = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-run').dispatchEvent('click');
    await expect(state).toHaveAttribute('data-state', 'complete', RUNTIME);
    await expect(state).toHaveAttribute('data-run-id', second);
  });

  test('breaking a rule of the game is an error, never a win, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    for (const { body, says } of LAB.misuse) {
      await expectError(page, `${LAB.define}\n    ${body}\n`, says);
    }
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('exceptions, missing answers and endless loops are named, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    await expectError(page, `${LAB.define}\n    raise RuntimeError("student marker")\n`, 'student marker');
    await expectError(page, `${LAB.define}\n    pass\n`, 'finished without returning anything');
    await expectError(page, `${LAB.define}\n    while True:\n        pass\n`, 'exceeded its 4000 ms time limit');
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('when Python cannot load, the page says so and still offers the kit', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.abort());
    await page.goto('./#challenge');
    await expectError(page, FIRST.solution, 'Python could not be loaded');
    await expect(page.locator('#student-python-kit a')).toBeVisible();
  });

  test('shared links carry the program without running it, and bad links are refused', async ({ page, context }) => {
    await page.goto('./#challenge');
    await page.locator('#student-code').fill(FIRST.control);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').evaluate((node) =>
      (node as HTMLInputElement).value || (node as HTMLAnchorElement).href || node.textContent || '',
    );
    expect(link).toContain('#share=');

    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\n${FIRST.control}`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');
    await expect(page.locator('#student-share-link')).toBeHidden();

    for (const [url, opened] of [[link, true], [`${page.url().split('#')[0]}#share=not-really-base64!!`, false]] as const) {
      const other = await context.newPage();
      const requested: string[] = [];
      other.on('request', (request) => requested.push(request.url()));
      await other.goto(url);
      if (opened) await expect(other.locator('#student-code')).toHaveValue(FIRST.control);
      else await expect(other.locator('#student-share-status')).toContainText('damaged');
      await expect(other.locator('#student-completed')).toHaveText('0');
      expect(requested.some((request) => request.includes('/pyodide/'))).toBe(false);
      await other.close();
    }
  });

  for (const [name, width] of [['desktop', 1280], ['phone', 380], ['small phone', 320]] as const) {
    test(`the finished panel passes axe and fits a ${name} screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./#challenge');
      expect(await wins(page, FIRST.solution)).toBe(10);
      await page.locator('#student-worked summary').click();
      const results = await new AxeBuilder({ page }).include('#challenge').include(LAB.reading).analyze();
      expect(results.violations).toEqual([]);
      const tooWide = await page.locator(`#challenge, ${LAB.reading}`).evaluateAll((nodes) =>
        nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.id),
      );
      expect(tooWide).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});
