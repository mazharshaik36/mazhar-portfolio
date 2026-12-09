import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const evidence = { id: 'projects-0-0', title: 'Business Online X', href: '#projects' };
const chatAnswer =
  '**Backend engineering** with Kafka.\n\n[Unsafe](javascript:alert%281%29) ![Remote](https://example.com/pixel.png)';
const citedChatAnswer = chatAnswer.replace('Kafka.', 'Kafka. [projects-0-0, experience-1-1]');
const stream = (...events: object[]) => ({
  status: 200,
  contentType: 'application/x-ndjson',
  body: events.map((event) => JSON.stringify(event)).join('\n') + '\n',
});

async function open(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore with AI' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  return page.getByRole('dialog');
}

test('portfolio navigation, lazy workspace, keyboard focus, themes and responsive layout', async ({
  page,
}, testInfo) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto('/');
  await expect(page).toHaveTitle(/Mazhar Hussain Shaik/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /vercel\.app/);
  expect(scripts.some((url) => url.includes('AIPortfolio-'))).toBe(false);
  const topbar = page.locator('.topbar');
  const launcherButton = topbar.getByRole('button', { name: 'Explore with AI' });
  const themeButton = topbar.locator('.theme-toggle');
  const restingStyle = (button: typeof launcherButton) =>
    button.evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.height, style.borderColor, style.backgroundColor, style.color, style.boxShadow];
    });
  async function assertHeaderControls() {
    await page.mouse.move(1, 160);
    await page.locator('body').click({ position: { x: 1, y: 160 } });
    await expect
      .poll(async () => {
        const [launcherStyle, themeStyle] = await Promise.all([
          restingStyle(launcherButton),
          restingStyle(themeButton),
        ]);
        return JSON.stringify(launcherStyle) === JSON.stringify(themeStyle);
      })
      .toBe(true);
    await topbar.locator('.brand').focus();
    let ring = '';
    for (const control of [launcherButton, themeButton]) {
      await page.keyboard.press('Tab');
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS('outline-width', '2px');
      await expect(control).toHaveCSS('outline-offset', '0px');
      await expect(control).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
      const outline = await control.evaluate((element) => getComputedStyle(element).outlineColor);
      if (ring) expect(outline).toBe(ring);
      ring = outline;
    }
  }
  await assertHeaderControls();
  await themeButton.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await assertHeaderControls();
  await page.getByRole('tab', { name: 'Experience' }).click();
  await expect(page).toHaveURL(/#experience$/);
  const launcher = page.getByRole('button', { name: 'Explore with AI' });
  await expect(
    page.locator('.topbar').getByRole('button', { name: 'Explore with AI' })
  ).toBeVisible();
  const footerName = page.locator('.content-footer .footer-name');
  await expect(footerName).toHaveText('MAZHAR HUSSAIN SHAIK');
  await footerName.scrollIntoViewIfNeeded();
  await expect(footerName).toBeInViewport();
  expect(
    await footerName.evaluate((name) => {
      const { x, y, width, height } = name.getBoundingClientRect();
      return name.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })
  ).toBe(true);
  const footer = page.locator('.content-footer');
  const privacyButton = footer.getByRole('button', { name: 'Privacy', exact: true });
  await expect(privacyButton).toHaveAttribute('aria-haspopup', 'dialog');
  expect(
    await footer.evaluate((element) => {
      const credit = element.querySelector('.footer-meta > span')!.getBoundingClientRect();
      const privacy = element.querySelector('.footer-privacy')!.getBoundingClientRect();
      const name = element.querySelector('.footer-name')!.getBoundingClientRect();
      const footerStyle = getComputedStyle(element);
      const frame = element.getBoundingClientRect();
      const center = (rect: DOMRect) => rect.top + rect.height / 2;
      return {
        ordered: credit.right <= privacy.left && privacy.right <= name.left,
        centered:
          Math.abs(center(credit) - center(privacy)) < 1 &&
          Math.abs(center(credit) - center(name)) < 1,
        aligned:
          Math.abs(credit.left - (frame.left + parseFloat(footerStyle.paddingLeft))) < 1 &&
          Math.abs(name.right - (frame.right - parseFloat(footerStyle.paddingRight))) < 1,
        fits: element.scrollWidth <= element.clientWidth,
      };
    })
  ).toEqual({ ordered: true, centered: true, aligned: true, fits: true });

  await launcher.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Close AI workspace' })).toBeFocused();
  expect(scripts.some((url) => url.includes('AIPortfolio-'))).toBe(true);
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Ask AI' })).toBeFocused();
  const box = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height);
  expect(await dialog.evaluate((panel) => panel.scrollWidth <= panel.clientWidth)).toBe(true);
  const accessibility = await new AxeBuilder({ page }).include('#ai-workspace').analyze();
  expect(
    accessibility.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    }))
  ).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('light-workspace.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await launcher.click();
  const darkAccessibility = await new AxeBuilder({ page }).include('#ai-workspace').analyze();
  expect(darkAccessibility.violations.map(({ id }) => id)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('dark-workspace.png') });
  await expect(dialog.getByText('AI Engineering Showcase', { exact: true })).toHaveCount(0);
});

test('career chat maintains context, renders safe Markdown, copies, regenerates and clears', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          document.documentElement.dataset.clipboardTest = value;
        },
      },
    });
  });
  const sent: { query: string; history: unknown[] }[] = [];
  await page.route('**/api/ai', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill(stream({ delta: citedChatAnswer }, { sources: [evidence] }));
  });
  const dialog = await open(page);
  const textbox = dialog.getByRole('textbox', { name: 'Your query' });
  const ask = dialog.getByRole('button', { name: 'Ask assistant' });
  await textbox.fill('Where did he use Kafka?');
  await ask.click();
  await expect(dialog.locator('strong', { hasText: 'Backend engineering' })).toBeVisible();
  await expect(dialog.getByText(/projects-0-0|experience-1-1/)).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: 'Unsafe' })).toHaveCount(0);
  await expect(dialog.locator('.ai-markdown img')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Copy answer' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-clipboard-test', chatAnswer);
  await textbox.fill('What project was that?');
  await ask.click();
  await expect(dialog.locator('strong', { hasText: 'Backend engineering' })).toHaveCount(2);
  expect(sent[1].history).toEqual([
    { role: 'user', text: sent[0].query },
    { role: 'assistant', text: chatAnswer },
  ]);
  await dialog.getByRole('button', { name: 'Regenerate' }).click();
  await expect.poll(() => sent.length).toBe(3);
  expect(sent[2]).toEqual(sent[1]);
  await expect(dialog.getByRole('link', { name: evidence.title })).toHaveCount(2);
  await dialog.getByRole('link', { name: evidence.title }).last().click();
  await expect(page).toHaveURL(/#projects$/);
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Explore with AI' }).click();
  await dialog.getByRole('button', { name: 'Clear conversation' }).click();
  await expect(dialog.getByText('What project was that?')).toHaveCount(0);
  await expect(textbox).toBeFocused();
});

test('stop releases the composer, ignores stale work and retry recovers from an API error', async ({
  page,
}) => {
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route('**/api/ai', async (route) => {
    if (++calls === 1) {
      await delayed;
      await route.fulfill(stream({ delta: 'Stale answer' }, { sources: [] })).catch(() => {});
    } else if (calls === 2) {
      await route.fulfill({ status: 429, json: { error: 'AI provider quota reached.' } });
    } else {
      await route.fulfill(stream({ delta: 'Recovered answer' }, { sources: [] }));
    }
  });
  const dialog = await open(page);
  await dialog.getByRole('textbox').fill('Kafka');
  await dialog.getByRole('button', { name: 'Ask assistant' }).click();
  await expect.poll(() => calls).toBe(1);
  await dialog.getByRole('button', { name: 'Stop generation' }).click();
  release();
  await expect(dialog.getByRole('status')).toHaveText('Request stopped.');
  await dialog.getByRole('button', { name: 'Retry' }).click();
  await expect(dialog.getByRole('status')).toHaveText('AI provider quota reached.');
  await dialog.getByRole('button', { name: 'Retry' }).click();
  await expect(dialog.getByText('Recovered answer')).toBeVisible();
  await expect(dialog.getByText('Stale answer')).toHaveCount(0);
});

test('role fit shows a cited assessment and search handles results and empty states', async ({
  page,
}, testInfo) => {
  await page.route('**/api/ai', (route) => {
    const { mode, query } = route.request().postDataJSON();
    if (mode === 'fit')
      return route.fulfill({
        json: {
          sources: [evidence],
          assessment: {
            summary: 'Documented engineering matches.',
            engineeringRoles: [
              {
                company: 'R STAR Technologies',
                role: 'Software Engineer',
                project: 'Emerson Electric · Enterprise Mobile Backend',
                period: 'Jun 2021 — Aug 2022',
                description: 'Developed enterprise backend services and integrations.',
              },
            ],

            durations: [
              { label: 'Backend engineering', months: 60 },
              { label: 'Leadership', months: null },
            ],
            requirements: [
              {
                requirement: 'Apache Kafka',
                status: 'demonstrated',
                explanation: 'Built Kafka integrations.',
                sourceIds: [evidence.id],
              },
              {
                requirement: 'Rust',
                status: 'not evidenced',
                explanation: 'No portfolio evidence.',
                sourceIds: [],
              },
            ],
          },
        },
      });
    return route.fulfill({
      json: {
        results:
          query === 'Kafka'
            ? [{ ...evidence, excerpt: 'Event-driven architecture with Apache Kafka.' }]
            : [],
      },
    });
  });
  const dialog = await open(page);
  await dialog.getByRole('button', { name: 'Role fit' }).click();
  await dialog
    .getByRole('textbox', { name: 'Job description' })
    .fill('Backend engineer with Apache Kafka and Rust. ' + 'Additional details. '.repeat(350));
  await dialog.getByRole('button', { name: 'Assess requirements' }).click();
  const assessment = dialog.getByRole('region', { name: 'Role assessment' });
  await expect(assessment.getByText('5 yr')).toBeVisible();
  await expect(assessment.getByText(/R STAR Technologies · Emerson Electric/)).toBeVisible();
  await expect(assessment.getByText('Duration unavailable', { exact: true })).toBeVisible();
  await expect(assessment.getByText('not evidenced')).toBeVisible();
  await expect(assessment.getByRole('link', { name: evidence.title })).toHaveAttribute(
    'href',
    '#projects'
  );
  await page.screenshot({ path: testInfo.outputPath('role-assessment.png') });
  await dialog.getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByRole('textbox').fill('Kafka');
  await dialog.getByRole('button', { name: 'Search portfolio' }).click();
  await expect(dialog.getByText('Event-driven architecture with Apache Kafka.')).toBeVisible();
  await dialog.getByRole('textbox').fill('xxyyzz');
  await dialog.getByRole('button', { name: 'Search portfolio' }).click();
  await expect(dialog.getByText(/No relevant evidence found/)).toBeVisible();
});

test('chat displays a partial answer before the stream completes', async ({ page }) => {
  await page.addInitScript(() => {
    const fetchOriginal = window.fetch;
    window.fetch = (input, init) => {
      if (input !== '/api/ai') return fetchOriginal(input, init);
      const encode = (payload: object) => new TextEncoder().encode(JSON.stringify(payload) + '\n');
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encode({ delta: 'The first part [projects-0' }));
          document.addEventListener(
            'finish-test-response',
            () => {
              controller.enqueue(encode({ delta: '-0] is now complete.' }));
              controller.enqueue(encode({ sources: [] }));
              controller.close();
            },
            { once: true }
          );
        },
      });
      return Promise.resolve(
        new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } })
      );
    };
  });
  const dialog = await open(page);
  const composer = dialog.getByRole('textbox');
  await composer.fill('Backend engineering');
  await composer.press('Shift+Enter');
  await expect(composer.locator('br')).not.toHaveCount(0);
  await composer.press('Enter');
  await expect(composer).toHaveText('');
  await expect(dialog.getByText('Backend engineering', { exact: true })).toBeVisible();
  await expect(dialog.getByText('The first part', { exact: true })).toBeVisible();
  await expect(dialog.getByText(/projects-0/)).toHaveCount(0);
  const stop = dialog.getByRole('button', { name: 'Stop generation' });
  await expect(stop).toHaveClass(/ai-send-button/);
  await expect(stop).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Ask assistant' })).toHaveCount(0);
  await page.evaluate(() => document.dispatchEvent(new Event('finish-test-response')));
  await expect(dialog.getByText('The first part is now complete.')).toBeVisible();
  await expect(dialog.getByRole('status')).toHaveText('Answer ready.');
});

test('privacy shares the case study frame and preserves the portfolio scroll position', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await page.route('**/api/analytics?action=policy', (route) =>
    route.fulfill({ json: { policy: 'consent-required' } })
  );
  await page.goto('/#projects');
  const privacyTrigger = page.getByRole('button', { name: 'Privacy', exact: true });
  const privacy = page.getByRole('dialog', { name: 'Privacy' });
  const close = privacy.getByRole('button', { name: 'Close privacy' });
  const caseStudyTrigger = page.getByRole('button', { name: 'Explore case study' });
  const caseStudy = page.getByRole('dialog');
  const caseStudyClose = caseStudy.getByRole('button', { name: 'Close case study' });
  const modalStyle = (dialog: typeof privacy) =>
    dialog.evaluate((element) => {
      const frame = getComputedStyle(element);
      const backdrop = getComputedStyle(element, '::backdrop');
      const inner = getComputedStyle(element.querySelector('.case-study-native-inner')!);
      const button = element.querySelector('.dialog-close')!.getBoundingClientRect();
      const header = element.querySelector('header')!.getBoundingClientRect();
      return {
        frame: [
          frame.backgroundColor,
          frame.border,
          frame.borderRadius,
          frame.color,
          frame.fontFamily,
        ],
        backdrop: [backdrop.backgroundColor, backdrop.backdropFilter],
        animation: [inner.animationName, inner.animationDuration, inner.animationTimingFunction],
        close: [Math.round(button.width), Math.round(button.height), header.right - button.right],
      };
    });

  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.locator('.theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await caseStudyTrigger.press('Enter');
    await expect(caseStudyClose).toBeFocused();
    const expectedStyle = await modalStyle(caseStudy);
    await page.screenshot({
      path: testInfo.outputPath(`${theme}-case-study.png`),
      animations: 'disabled',
    });
    await caseStudyClose.click();
    await expect(caseStudyTrigger).toBeFocused();

    await privacyTrigger.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => scrollY);
    await privacyTrigger.press('Enter');
    await expect(close).toBeFocused();
    await expect(privacy.getByRole('button', { name: 'Allow analytics' })).toBeVisible();
    expect(await modalStyle(privacy)).toEqual(expectedStyle);
    const disclosure = privacy.getByRole('region', { name: 'Privacy disclosure' });
    expect(
      await disclosure.evaluate((element) => {
        const lastRow = element.lastElementChild!.getBoundingClientRect();
        const bounds = element.getBoundingClientRect();
        return Math.abs(
          bounds.bottom - parseFloat(getComputedStyle(element).paddingBottom) - lastRow.bottom
        );
      })
    ).toBeLessThan(1);
    await expect(page).toHaveURL('/#projects');
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    await page.screenshot({
      path: testInfo.outputPath(`${theme}-privacy.png`),
      animations: 'disabled',
    });
    await page.mouse.move(1, 1);
    await page.mouse.wheel(0, -300);
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    await page.mouse.click(1, 1);
    await expect(privacy).toBeHidden();
    await expect(privacyTrigger).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
  }

  await page.setViewportSize({ width: page.viewportSize()!.width, height: 180 });
  await privacyTrigger.scrollIntoViewIfNeeded();
  const scrollBefore = await page.evaluate(() => scrollY);
  await privacyTrigger.press('Space');
  const disclosure = privacy.getByRole('region', { name: 'Privacy disclosure' });
  await page.keyboard.press('Tab');
  await expect(disclosure).toBeFocused();
  await page.keyboard.press('End');
  await expect.poll(() => disclosure.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(close).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(privacy).toBeHidden();
  await expect(privacyTrigger).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('popup close controls share their appearance and respect reduced motion', async ({ page }) => {
  await page.goto('/#projects');
  await page.getByRole('button', { name: 'Explore case study' }).press('Enter');
  const caseClose = page.getByRole('button', { name: 'Close case study' });
  const selectedStyle = (button: typeof caseClose) =>
    button.evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.backgroundColor, style.borderColor, style.color, style.boxShadow];
    });
  const caseSelection = await selectedStyle(
    page.locator('.case-study-nav-item[aria-current="step"]')
  );

  const closeStyle = (button: typeof caseClose) =>
    button.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        width: style.width,
        height: style.height,
        borderRadius: style.borderRadius,
        background: style.backgroundColor,
        iconTransition: getComputedStyle(element.querySelector('svg')!).transitionDuration,
      };
    });
  async function expectSingleRing(button: typeof caseClose) {
    await expect(button).toBeFocused();
    await expect(button).toHaveCSS('outline-width', '2px');
    await expect(button).toHaveCSS('outline-offset', '0px');
    await expect(button).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
    const focusedSurface = await button.evaluate((element) => {
      const swatch = document.createElement('span');
      swatch.style.color = 'var(--surface-2)';
      element.append(swatch);
      const color = getComputedStyle(swatch).color;
      swatch.remove();
      return color;
    });
    await expect(button).toHaveCSS('background-color', focusedSurface);
    const usesThemeAccent = await button.evaluate((element) => {
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent');
      const swatch = document.createElement('span');
      swatch.style.color = accent;
      element.append(swatch);
      const matches = getComputedStyle(element).outlineColor === getComputedStyle(swatch).color;
      swatch.remove();
      return matches;
    });
    expect(usesThemeAccent).toBe(true);
  }

  await expectSingleRing(caseClose);
  const projectStyle = await closeStyle(caseClose);
  expect(projectStyle.iconTransition).toBe('0.18s');
  await caseClose.click();

  await page.getByRole('button', { name: 'Explore with AI' }).press('Enter');
  const aiClose = page.getByRole('button', { name: 'Close AI workspace' });
  const currentTool = page.getByRole('button', { name: 'Ask AI', pressed: true });
  expect(await selectedStyle(currentTool)).toEqual(caseSelection);

  await expectSingleRing(aiClose);
  expect(await closeStyle(aiClose)).toEqual(projectStyle);

  await aiClose.hover();
  const icon = aiClose.locator('svg');
  await expect(icon).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(icon).toHaveCSS('transform', 'none');
  await page.getByRole('button', { name: 'Role fit' }).click();
  await page.getByRole('textbox', { name: 'Job description' }).fill('Backend engineering');
  const assess = page.getByRole('button', { name: 'Assess requirements' });
  await expect(assess).toBeEnabled();
  await expect(assess).toHaveClass(/ai-send-button/);
  await aiClose.click();
  await expect(page.getByRole('dialog')).toBeHidden();
  if (page.viewportSize()!.width >= 821) {
    await page.getByRole('tab', { name: 'Experience' }).click();
    await page.getByRole('button', { name: 'View detailed experience' }).press('Enter');
    const detailsClose = page.getByRole('button', { name: 'Close details' });
    await expectSingleRing(detailsClose);
    await detailsClose.click();
  }

  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Explore with AI' }).press('Enter');
  await expectSingleRing(aiClose);
  await aiClose.click();
  await page.getByRole('tab', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Explore case study' }).press('Enter');
  await expectSingleRing(caseClose);
});

test('quota fallback shows portfolio evidence in chat and role fit', async ({ page }) => {
  let chatRequests = 0;
  await page.route('**/api/ai', (route) => {
    const { mode } = route.request().postDataJSON();
    const fallback = {
      answer: 'The AI usage limit has been reached. Showing keyword matches from the portfolio.',
      results: [{ ...evidence, excerpt: 'Event-driven architecture with Apache Kafka.' }],
    };
    if (mode === 'chat' && ++chatRequests === 2) return route.fulfill(stream({ fallback }));
    return route.fulfill({ json: fallback });
  });
  const dialog = await open(page);
  const results = dialog.getByRole('region', { name: 'Related portfolio results' });
  for (let index = 0; index < 2; index++) {
    await dialog.getByRole('textbox').fill('Kafka');
    await dialog.getByRole('button', { name: 'Ask assistant' }).click();
    await expect(results.getByText(/AI usage limit has been reached/)).toBeVisible();
    await expect(results.getByRole('link', { name: evidence.title })).toBeVisible();
  }
  await dialog.getByRole('button', { name: 'Role fit' }).click();
  await dialog.getByRole('textbox').fill('Kafka engineer');
  await dialog.getByRole('button', { name: 'Assess requirements' }).click();
  await expect(results.getByRole('link', { name: evidence.title })).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Role assessment' })).toHaveCount(0);
});

test('search results scroll between the fixed tool heading and composer', async ({ page }) => {
  await page.route('**/api/ai', (route) =>
    route.fulfill({
      json: {
        results: Array.from({ length: 5 }, (_, index) => ({
          ...evidence,
          id: `search-${index}`,
          title: `Engineering evidence ${index + 1}`,
          excerpt: 'Backend integrations and event-driven services. '.repeat(8),
        })),
      },
    })
  );
  const dialog = await open(page);
  await dialog.getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByRole('textbox').fill('Event-driven systems');
  await dialog.getByRole('button', { name: 'Search portfolio' }).click();
  const results = dialog.getByRole('region', { name: 'Search results' });
  await expect(results.getByRole('link')).toHaveCount(5);
  const pane = dialog.getByLabel('Semantic Search content');
  const heading = dialog.getByRole('heading', { name: 'Semantic Search' });
  const composer = dialog.getByRole('textbox');
  const beforeHeading = await heading.boundingBox();
  const beforeComposer = await composer.boundingBox();
  const paneBox = await pane.boundingBox();
  const introBox = await dialog.locator('.ai-intro-compact').boundingBox();
  const resultsBox = await results.boundingBox();
  expect(introBox!.x).toBeCloseTo(resultsBox!.x, 0);
  expect(introBox!.width).toBeCloseTo(resultsBox!.width, 0);
  expect(paneBox!.y - (introBox!.y + introBox!.height)).toBeGreaterThanOrEqual(8);
  await pane.focus();
  await expect(pane).toHaveCSS('outline-style', 'none');
  await expect(pane).toHaveCSS('mask-image', /linear-gradient/);
  await expect(pane).toHaveCSS('scroll-padding-top', '12px');
  await page.keyboard.press('End');
  await expect.poll(() => pane.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect((await heading.boundingBox())!.y).toBe(beforeHeading!.y);
  expect((await composer.boundingBox())!.y).toBe(beforeComposer!.y);
  const lastResult = results.getByRole('link').last();
  await lastResult.scrollIntoViewIfNeeded();
  await expect(lastResult).toBeInViewport();
  expect((await heading.boundingBox())!.y).toBe(beforeHeading!.y);
});

test('voice typing adds editable text and sends only on confirmation', async ({ page }) => {
  await page.addInitScript(() => {
    class MockSpeech {
      onresult?: (event: object) => void;
      onend?: () => void;
      onerror?: (event: object) => void;
      start() {
        const data = document.documentElement.dataset;
        data.speechStarts = String(Number(data.speechStarts ?? 0) + 1);
        if (data.endSpeechEarly === 'true') {
          delete data.endSpeechEarly;
          setTimeout(() => this.onend?.(), 20);
        }
      }
      stop() {
        if (document.documentElement.dataset.silentDictation) {
          this.onerror?.({ error: 'no-speech' });
          this.onend?.();
          return;
        }
        this.onresult?.({
          resultIndex: 0,
          results: [{ isFinal: true, 0: { transcript: 'about Emerson' } }],
        });
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: MockSpeech });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => ({
        getTracks: () => [
          {
            stop: () => {
              document.documentElement.dataset.micStopped = 'true';
            },
          },
        ],
      }),
    });
    class MockAudioContext {
      state = 'running';
      createAnalyser() {
        return {
          fftSize: 1024,
          getFloatTimeDomainData(samples: Float32Array) {
            samples.fill(Number(document.documentElement.dataset.micAmplitude ?? 0));
          },
        };
      }
      createMediaStreamSource() {
        return { connect() {} };
      }
      async close() {
        this.state = 'closed';
      }
    }
    Object.defineProperty(window, 'AudioContext', { value: MockAudioContext });
  });

  const queries: string[] = [];
  await page.route('**/api/ai', (route) => {
    queries.push(route.request().postDataJSON().query);
    return route.fulfill(stream({ delta: 'Emerson is documented.' }, { sources: [] }));
  });

  const dialog = await open(page);
  const composer = dialog.getByRole('textbox', { name: 'Your query' });
  await composer.fill('Tell me');
  const microphone = dialog.getByRole('button', { name: 'Use voice typing' });
  await expect(microphone).toHaveCSS('border-top-width', '0px');
  await expect(microphone).toHaveCSS('border-radius', '50%');
  await microphone.focus();
  await dialog.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map(({ finished }) => finished));
  });
  const ring = await microphone.evaluate((element) => {
    const style = getComputedStyle(element);
    return parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
  });
  const micBounds = await microphone.boundingBox();
  const sendBounds = await dialog.getByRole('button', { name: 'Ask assistant' }).boundingBox();
  expect(sendBounds!.x - (micBounds!.x + micBounds!.width + ring)).toBeGreaterThanOrEqual(4);
  const composerBounds = await dialog.locator('.ai-composer form').boundingBox();
  expect(micBounds!.y - ring - composerBounds!.y).toBeGreaterThanOrEqual(3);
  expect(
    composerBounds!.y + composerBounds!.height - (micBounds!.y + micBounds!.height + ring)
  ).toBeGreaterThanOrEqual(3);
  await microphone.click();
  await expect(dialog.locator('.ai-voice-status')).toBeEmpty();
  await expect(dialog.getByRole('button', { name: 'Stop dictation' })).toHaveCSS(
    'border-top-width',
    '0px'
  );
  const waveform = dialog.locator('.ai-waveform');
  await expect(waveform).toBeVisible();
  const cancel = dialog.getByRole('button', { name: 'Cancel dictation' });
  expect((await cancel.boundingBox())!.x).toBeLessThan((await waveform.boundingBox())!.x);
  await cancel.hover();
  await expect(dialog.locator('.ai-cancel-control .ai-voice-tooltip')).toBeVisible();
  const strip = dialog.locator('form[data-recording]');
  await expect(strip.getByRole('button', { name: 'Stop dictation' })).toBeVisible();
  await expect(strip.locator('.ai-waveform')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  await cancel.click();
  await expect(composer).toHaveText('Tell me');
  await expect(composer).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-mic-stopped', 'true');
  expect(queries).toEqual([]);
  await page.evaluate(() => {
    delete document.documentElement.dataset.micStopped;
    document.documentElement.dataset.endSpeechEarly = 'true';
  });
  await microphone.click();
  await expect(page.locator('html')).toHaveAttribute('data-speech-starts', '3');
  await expect(dialog.getByRole('button', { name: 'Stop dictation' })).toBeVisible();
  const newestBar = waveform.locator('span').last();
  const barLevel = () => newestBar.evaluate((bar) => bar.style.getPropertyValue('--voice-level'));
  await expect.poll(barLevel).toBe('0.000');
  await page.evaluate(() => {
    document.documentElement.dataset.micAmplitude = '0.2';
  });
  await expect.poll(async () => Number(await barLevel())).toBeGreaterThan(0.8);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(waveform.locator('.ai-waveform-track')).toHaveCSS('transform', 'none');
  await expect(newestBar).toHaveCSS('height', '6px');
  const stop = dialog.getByRole('button', { name: 'Stop dictation' });
  await stop.hover();
  await expect(
    dialog.locator('.ai-voice-tooltip').filter({ hasText: 'Stop dictation' })
  ).toHaveText('Stop dictation Esc');
  await expect(
    dialog.locator('.ai-voice-tooltip').filter({ hasText: 'Stop dictation' })
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(waveform).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-mic-stopped', 'true');
  await expect(composer).toHaveText('Tell me about Emerson');
  await expect(dialog.locator('.ai-voice-status')).toBeEmpty();
  await page.evaluate(() => {
    document.documentElement.dataset.silentDictation = 'true';
  });
  await microphone.click();
  await dialog.getByRole('button', { name: 'Stop dictation' }).click();
  await expect(composer).toHaveText('Tell me about Emerson');
  await expect(dialog.locator('.ai-voice-status')).toBeEmpty();

  expect(queries).toEqual([]);
  await composer.fill('Tell me about the Emerson project');
  await composer.press('Enter');
  await expect(dialog.getByText('Emerson is documented.')).toBeVisible();
  expect(queries).toEqual(['Tell me about the Emerson project']);
  for (const name of ['Role fit', 'Search']) {
    await dialog.getByRole('button', { name, exact: true }).click();
    const input = dialog.getByRole('textbox');
    await input.fill('Existing draft');
    await microphone.click();
    await expect(waveform).toBeVisible();
    await cancel.click();
    await expect(input).toHaveText('Existing draft');
  }
});

test('chat composer grows, scrolls at its cap and sends through the icon button', async ({
  page,
}) => {
  await page.route('**/api/ai', (route) =>
    route.fulfill(stream({ delta: 'Portfolio response.' }, { sources: [] }))
  );
  const dialog = await open(page);
  const composer = dialog.getByRole('textbox', { name: 'Your query' });
  const send = dialog.getByRole('button', { name: 'Ask assistant' });
  await expect(composer).toHaveAttribute('contenteditable', 'true');
  await expect(composer).toHaveCSS('text-align', 'start');
  await expect(send).toHaveText('');
  await expect(send.locator('svg')).toBeVisible();
  const sendBox = await send.boundingBox();
  const formBox = await dialog.locator('.ai-composer form').boundingBox();
  expect(formBox!.x + formBox!.width - (sendBox!.x + sendBox!.width)).toBeCloseTo(11, 0);
  const height = () => composer.evaluate((field) => field.clientHeight);
  const initial = await height();
  expect(initial).toBeLessThanOrEqual(39);
  await composer.fill('First line\nSecond line\nThird line');
  await expect.poll(height).toBeGreaterThan(initial);
  await composer.fill(Array.from({ length: 16 }, (_, index) => `Line ${index + 1}`).join('\n'));
  await expect
    .poll(() => composer.evaluate((field) => field.scrollHeight - field.clientHeight))
    .toBeGreaterThan(0);
  await expect(composer).toHaveCSS('overflow-y', 'auto');
  const capped = await height();
  await composer.fill('One more line\n'.repeat(30));
  await expect.poll(height).toBe(capped);
  await send.click();
  await expect(composer).toHaveText('');
  await expect.poll(height).toBe(initial);
  await expect(dialog.getByText('Portfolio response.')).toBeVisible();
});

test('role fit and search share the one-line composer and inline stop control', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const originalFetch = window.fetch;
    window.fetch = (input, init) => {
      if (input !== '/api/ai') return originalFetch(input, init);
      return new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
      });
    };
  });
  const dialog = await open(page);
  for (const [toolName, action] of [
    ['Role fit', 'Assess requirements'],
    ['Search', 'Search portfolio'],
  ]) {
    await dialog.getByRole('button', { name: toolName, exact: true }).click();
    const input = dialog.getByRole('textbox');
    await expect(input).toBeVisible();
    expect(await input.evaluate((field) => field.clientHeight)).toBeLessThanOrEqual(39);
    await expect(input).toHaveCSS('text-align', 'start');
    await input.fill('Backend engineering');
    await expect(input).toHaveCSS('text-align', 'start');
    await input.press('Shift+Enter');
    await expect(input.locator('br')).not.toHaveCount(0);
    const send = dialog.getByRole('button', { name: action });
    await expect(send).toHaveText('');
    await input.press('Enter');
    const stop = dialog.getByRole('button', { name: 'Stop generation' });
    await expect(stop).toHaveClass(/ai-send-button/);
    await stop.click();
    await expect(dialog.getByRole('status')).toHaveText('Request stopped.');
    await expect(input).toHaveText('');
    await expect(send).toBeVisible();
  }
});

test('selected text is formatted in place and stays editable', async ({ page }) => {
  await page.route('**/api/ai', (route) =>
    route.fulfill(stream({ delta: 'Portfolio response.' }, { sources: [] }))
  );
  const dialog = await open(page);
  const input = dialog.getByRole('textbox', { name: 'Your query' });
  const toolbar = dialog.getByRole('group', { name: 'Selected text formatting' });
  async function selectLine(text: string) {
    await input.fill(text);
    await input.press('ControlOrMeta+a');
    await expect(toolbar).toBeVisible();
  }

  await selectLine('Emerson');
  await toolbar.getByRole('button', { name: 'Bold' }).click();
  await expect(input.locator('strong')).toHaveText('Emerson');
  await expect(input).toHaveText('Emerson');
  await expect(dialog.getByRole('button', { name: 'Edit draft' })).toHaveCount(0);
  await toolbar.getByRole('button', { name: 'Italic' }).click();
  await expect(input.locator('em')).toHaveText('Emerson');
  await expect(input.locator('em')).toHaveCSS('font-style', 'italic');
  await expect(input.locator('em')).toHaveCSS('font-synthesis-style', 'auto');
  await expect(input.locator('strong')).toHaveText('Emerson');
  await expect(toolbar).toBeVisible();
  await input.press('ArrowRight');
  await input.press('!');
  await expect(input).toHaveText('Emerson!');

  const headingSizes: number[] = [];
  for (const level of [1, 2, 3]) {
    await selectLine('Emerson');
    await toolbar
      .getByRole('combobox', { name: 'Text style' })
      .selectOption({ label: `Heading ${level}` });
    const heading = input.getByRole('heading', { level });
    await expect(heading).toBeVisible();
    await expect(toolbar).toBeHidden();
    await expect(input.locator(':scope > *')).toHaveCount(1);
    await input.press('ArrowRight');
    await input.press('!');
    await expect(heading).toHaveText('Emerson!');
    await expect(input.locator(':scope > *')).toHaveCount(1);
    headingSizes.push(
      await heading.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
    );
    await input.press('ControlOrMeta+a');
    await toolbar.getByRole('combobox', { name: 'Text style' }).selectOption({ label: 'Text' });
    await expect(input.getByRole('heading')).toHaveCount(0);
    await expect(toolbar).toBeHidden();
  }

  expect(headingSizes[0]).toBeGreaterThan(headingSizes[1]);
  expect(headingSizes[1]).toBeGreaterThan(headingSizes[2]);

  for (const [style, tag] of [
    ['Numbered list', 'ol'],
    ['Bulleted list', 'ul'],
  ]) {
    await selectLine('Emerson');
    await toolbar.getByRole('combobox', { name: 'Text style' }).selectOption({ label: style });
    await expect(input.locator(`${tag} > li`)).toHaveText('Emerson');
    await expect(toolbar).toBeHidden();
    await expect(input.locator(tag)).toHaveCSS(
      'list-style-type',
      tag === 'ol' ? 'decimal' : 'disc'
    );
    await input.press('ControlOrMeta+a');
    await toolbar.getByRole('combobox', { name: 'Text style' }).selectOption({ label: 'Text' });
  }

  await selectLine('Emerson');
  await toolbar.getByRole('button', { name: 'Add link' }).click();
  await toolbar.getByRole('textbox', { name: 'Link URL' }).fill('https://example.com');
  await toolbar.getByRole('button', { name: 'Apply link' }).click();
  await expect(input.getByRole('link', { name: 'Emerson' })).toHaveAttribute(
    'href',
    'https://example.com/'
  );
  await expect(toolbar).toBeVisible();
  await dialog.getByRole('button', { name: 'Role fit' }).click();
  await dialog.getByRole('button', { name: 'Ask AI' }).click();
  await selectLine('Emerson');
  const bold = toolbar.getByRole('button', { name: 'Bold' });
  await expect(bold).toHaveAttribute('aria-pressed', 'false');
  await bold.click();
  await expect(bold).toHaveAttribute('aria-pressed', 'true');
  await expect(input.locator('strong')).toHaveText('Emerson');
  await dialog.getByRole('button', { name: 'Ask assistant' }).click();
  await expect(dialog.locator('.ai-question-format strong')).toHaveText('Emerson');
  await expect(dialog.getByText('Portfolio response.')).toBeVisible();
});
