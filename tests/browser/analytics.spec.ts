import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function expectAnalyticsBranding(page: Page) {
  await expect(page).toHaveTitle('Portfolio Analytics | Mazhar Shaik');
  const favicon = page.locator('head link[rel~="icon"]');
  await expect(favicon).toHaveCount(1);
  await expect(favicon).toHaveAttribute('href', '/analytics-favicon.svg');
  const headingIcon = page
    .getByRole('heading', { name: 'Visitor analytics', exact: true })
    .locator('img');
  await expect(headingIcon).toHaveAttribute('src', '/analytics-favicon.svg');
  await expect
    .poll(() => headingIcon.evaluate((icon: HTMLImageElement) => icon.naturalWidth))
    .toBeGreaterThan(0);
}

async function expectPortfolioBranding(page: Page) {
  await expect(page).toHaveTitle('Mazhar Hussain Shaik | Senior / Lead Backend Engineer');
  const favicon = page.locator('head link[rel~="icon"]');
  await expect(favicon).toHaveCount(1);
  await expect(favicon).toHaveAttribute('href', '/favicon.svg');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://mazhar-portfolio-gamma.vercel.app/'
  );
  const shareImage = 'https://mazhar-portfolio-gamma.vercel.app/og-image.png';
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', shareImage);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', shareImage);
}

test('server sign-in guards dashboard and APIs; dashboard supports IST, session details and CSV', async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const denied = await request.get('/api/analytics?action=events&page=1');
  expect(denied.status()).toBe(401);
  expect(denied.headers()['cache-control']).toContain('no-store');
  const initial = await page.goto('/admin/analytics');
  expect(initial?.status()).toBe(401);
  expect(initial?.headers()['x-robots-tag']).toContain('noindex');
  await expectAnalyticsBranding(page);
  await page.reload();
  await expectAnalyticsBranding(page);
  await page.getByLabel('Admin password').fill('fixture-password-for-browser-tests');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Visitor activity' })).toBeVisible();
  await expectAnalyticsBranding(page);
  await page.reload();
  await expectAnalyticsBranding(page);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Traffic and engagement' })).toBeVisible();
  const filterButtons = page.locator('.analytics-filter-buttons button');
  const measureButtons = () =>
    filterButtons.evaluateAll((elements) =>
      elements.map((button) => {
        const { x, top, bottom, width, height } = button.getBoundingClientRect();
        const { padding, fontSize, fontWeight, borderRadius, justifyContent, alignItems } =
          getComputedStyle(button);
        return {
          x,
          top,
          bottom,
          width,
          height,
          padding,
          fontSize,
          fontWeight,
          borderRadius,
          justifyContent,
          alignItems,
        };
      })
    );
  const [applyButton, resetButton] = await measureButtons();
  expect(resetButton.top - applyButton.bottom).toBe(8);
  expect(resetButton).toEqual({ ...applyButton, top: resetButton.top, bottom: resetButton.bottom });
  expect(applyButton.justifyContent).toBe('center');
  expect(applyButton.alignItems).toBe('center');
  await filterButtons.evaluateAll((buttons) => {
    buttons.forEach((button) => ((button as HTMLButtonElement).disabled = true));
  });
  expect(await measureButtons()).toEqual([applyButton, resetButton]);
  await filterButtons.evaluateAll((buttons) => {
    buttons.forEach((button) => ((button as HTMLButtonElement).disabled = false));
  });

  const first = page.locator('.analytics-activity-row').first();
  await expect(first.locator('time')).toHaveText(/\d{2}:\d{2}:\d{2} [AP]M IST/);
  await expect(first).toContainText('Hyderabad, India');
  const pages = page.getByRole('navigation', { name: 'Activity pages' });
  const rows = page.locator('.analytics-activity-row');
  const sizes = page.getByLabel('Rows per page');
  await expect(rows).toHaveCount(10);
  await expect(pages).toContainText('Showing 1–10 of 248 records');
  await expect(pages.getByRole('button', { name: 'First' })).toBeDisabled();
  await expect(pages.getByRole('button', { name: 'Previous' })).toBeDisabled();
  await pages.getByRole('button', { name: 'Next' }).click();
  await expect(pages).toContainText('Page 2 of 25');
  await expect(pages).toContainText('Showing 11–20 of 248 records');
  await pages.getByRole('button', { name: 'Last' }).click();
  await expect(pages).toContainText('Page 25 of 25');
  await expect(rows).toHaveCount(8);
  await expect(pages.getByRole('button', { name: 'Next' })).toBeDisabled();
  await expect(pages.getByRole('button', { name: 'Last' })).toBeDisabled();
  await pages.getByRole('button', { name: 'Previous' }).click();
  await expect(pages).toContainText('Page 24 of 25');
  await sizes.selectOption('25');
  await expect(pages).toContainText('Page 1 of 10');
  await expect(rows).toHaveCount(25);
  await sizes.selectOption('50');
  await expect(rows).toHaveCount(50);
  await sizes.selectOption('100');
  await expect(rows).toHaveCount(100);
  await pages.getByRole('button', { name: 'Last' }).click();
  await expect(pages).toContainText('Page 3 of 3');
  await expect(rows).toHaveCount(48);
  await pages.getByRole('button', { name: 'First' }).click();
  await expect(pages).toContainText('Page 1 of 3');
  await sizes.selectOption('10');
  await expect(rows).toHaveCount(10);

  await page.clock.install();
  const polling = page.getByRole('checkbox', { name: 'Auto-refresh (30s)' });
  await polling.check();
  const firstPageRequest = (url: URL) =>
    url.searchParams.get('action') === 'events' && url.searchParams.get('page') === '1';
  for (let i = 0; i < 3; i++) {
    const refreshed = page.waitForResponse((response) => firstPageRequest(new URL(response.url())));
    await page.clock.fastForward(30_000);
    await refreshed;
    await expect(rows).toHaveCount(10);
    await expect(pages.getByRole('button', { name: 'Next' })).toBeEnabled();
  }
  await pages.getByRole('button', { name: 'Next' }).click();
  await expect(pages).toContainText('Page 2 of 25');
  let polled = 0;
  const observe = (request: import('@playwright/test').Request) => {
    if (new URL(request.url()).searchParams.get('action') === 'events') polled++;
  };
  page.on('request', observe);
  await page.clock.fastForward(60_000);
  expect(polled).toBe(0);
  await expect(rows).toHaveCount(10);
  await polling.uncheck();
  page.off('request', observe);

  await first.locator('summary').press('Enter');
  await expect(first.getByText('Session 11111111-1111-4111-8111-0000000007d0')).toBeVisible();
  await expect(first.getByRole('button', { name: 'Next session events' })).toBeVisible();

  const held = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route(
    (url) => url.searchParams.get('action') === 'events' && url.searchParams.get('page') === '3',
    async (route) => {
      held.resolve();
      await release.promise;
      await route.continue().catch(() => {});
    },
    { times: 1 }
  );
  await pages.getByRole('button', { name: 'Next' }).click();
  await held.promise;
  await page.getByLabel('Search activity').fill('unknown-test-value');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('No activity matches these filters.')).toBeVisible();
  await expect(pages).toContainText('Showing 0 of 0 records');
  await expect(pages).toContainText('Page 0 of 0');
  release.resolve();
  await expect(rows).toHaveCount(0);
  await expectAnalyticsBranding(page);
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(first).toBeVisible();
  await expect(pages).toContainText('Page 1 of 25');
  await page.getByRole('button', { name: 'Exclude this browser' }).click();
  await expect(
    page.getByText('This browser is excluded after sign-out.', { exact: false })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Re-enable tracking for this browser' }).click();
  await expect(
    page.getByText('Signed-in visits from this browser are excluded.', { exact: false })
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^portfolio-analytics-.*\.csv$/);
  const csv = await readFile((await file.path())!, 'utf8');
  expect(csv.trim().split('\r\n')).toHaveLength(249);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const result = await new AxeBuilder({ page }).include('.analytics-dashboard').analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
  await page.getByRole('link', { name: 'Portfolio', exact: true }).click();
  await expectPortfolioBranding(page);
  await page.getByRole('tab', { name: 'Projects', exact: true }).click();
  await expectPortfolioBranding(page);
  await page.goBack();
  await expectPortfolioBranding(page);
  await page.goBack();
  await expectAnalyticsBranding(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Admin password')).toBeVisible();
  await expectAnalyticsBranding(page);
  expect((await page.request.get('/api/analytics?action=summary')).status()).toBe(401);
  await page.getByRole('link', { name: 'Back to portfolio' }).click();
  await expectPortfolioBranding(page);
});

test('eligible visits start once in the background and preserve opt-out and GPC', async ({
  page,
  context,
}) => {
  const batches: {
    visitor: string;
    session: string;
    events: { id: string; type: string; section: string }[];
  }[] = [];
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await page.route('**/api/analytics?action=policy', (route) =>
    route.fulfill({ json: { policy: 'default-on' } })
  );
  await page.route('**/api/analytics?action=track', async (route) => {
    batches.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto('/?utm_source=linkedin&utm_campaign=ignore-person@example.com');
  await expect(page.getByRole('button', { name: 'Explore with AI' })).toBeVisible();
  const privacyButton = page.getByRole('button', { name: 'Privacy', exact: true });
  await expect(page.getByRole('heading', { name: 'Privacy' })).toHaveCount(0);
  await expect(page.getByText(/This portfolio uses first-party analytics/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Turn off analytics' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Allow analytics' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('a[href*="/admin/analytics"]')).toHaveCount(0);
  await expect
    .poll(() => batches.flatMap(({ events }) => events.map(({ type }) => type)))
    .toEqual(['session_started', 'page_view', 'section_viewed']);
  expect(JSON.stringify(batches)).not.toContain('ignore-person');
  expect((await context.cookies()).some(({ name }) => name === 'portfolio_analytics_consent')).toBe(
    false
  );
  const first = batches[0];
  await page.getByRole('tab', { name: 'Projects', exact: true }).click();
  await expect
    .poll(() => batches.flatMap(({ events }) => events.map(({ type, section }) => [type, section])))
    .toContainEqual(['project_viewed', 'projects']);
  const beforeReload = batches.flatMap(({ events }) => events).length;
  await page.reload();
  await expect
    .poll(() => batches.flatMap(({ events }) => events).length)
    .toBeGreaterThan(beforeReload);
  const newest = batches.at(-1);
  expect(newest?.visitor).toBe(first.visitor);
  expect(newest?.session).toBe(first.session);
  expect(
    batches.flatMap(({ events }) => events).filter(({ type }) => type === 'session_started')
  ).toHaveLength(1);
  await privacyButton.click();
  await expect(page).toHaveURL(/#projects$/);
  const dialog = page.getByRole('dialog', { name: 'Privacy' });
  await expect(dialog.getByText(/This portfolio uses first-party analytics/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Turn off analytics' }).click();
  expect(
    batches.flatMap(({ events }) => events).filter(({ type }) => type === 'page_view')
  ).toHaveLength(2);
  expect(await page.evaluate(() => localStorage.getItem('portfolio.analytics.visitor'))).toBeNull();
  expect(
    await page.evaluate(() => sessionStorage.getItem('portfolio.analytics.session'))
  ).toBeNull();
  const optOutCount = batches.length;
  await dialog.getByRole('button', { name: 'Close privacy' }).click();
  await expect(privacyButton).toBeFocused();
  await privacyButton.click();
  await expect(dialog.getByRole('button', { name: 'Allow analytics' })).toBeVisible();
  await page.reload();
  await expect(dialog).toBeHidden();
  await privacyButton.click();
  await expect(dialog.getByRole('button', { name: 'Allow analytics' })).toBeVisible();
  expect(
    (await context.cookies()).find(({ name }) => name === 'portfolio_analytics_consent')?.value
  ).toBe('no');
  expect(batches).toHaveLength(optOutCount);
  await page.keyboard.press('Escape');
  await expectPortfolioBranding(page);
  expect(batches).toHaveLength(optOutCount);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true })
  );
  await page.reload();
  await privacyButton.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('status')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Allow analytics' })).toHaveCount(0);
  expect(batches).toHaveLength(optOutCount);
});

test('engagement counts visible time and ignores an inactive tab', async ({ page }) => {
  const updates: number[] = [];
  await page.clock.install();
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await page.route('**/api/analytics?action=policy', (route) =>
    route.fulfill({ json: { policy: 'default-on' } })
  );
  await page.route('**/api/analytics?action=track', async (route) => {
    const payload = route.request().postDataJSON() as {
      events: { type: string; seconds?: number }[];
    };
    for (const event of payload.events)
      if (event.type === 'engagement' && event.seconds) updates.push(event.seconds);
    await route.fulfill({ status: 204 });
  });
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('portfolio.analytics.visitor')))
    .not.toBeNull();
  await page.clock.fastForward(64_000);
  await page.clock.runFor(2_000);
  await expect.poll(() => updates.length).toBeGreaterThan(0);
  expect(updates[0]).toBeGreaterThanOrEqual(59);

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(2_000);
  const count = updates.length;
  await page.clock.fastForward(120_000);
  expect(updates).toHaveLength(count);
});

test('prior consent buttons match and opt-in starts analytics without navigating', async ({
  page,
}) => {
  const pageViews: string[] = [];
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  await page.route('**/api/analytics?action=policy', (route) =>
    route.fulfill({ json: { policy: 'consent-required' } })
  );
  await page.route('**/api/analytics?action=track', async (route) => {
    const payload = route.request().postDataJSON() as {
      events: { type: string; section: string }[];
    };
    pageViews.push(
      ...payload.events.filter(({ type }) => type === 'page_view').map(({ section }) => section)
    );
    await route.fulfill({ status: 204 });
  });
  await page.goto('/#projects');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const privacyButton = page.getByRole('button', { name: 'Privacy', exact: true });
  await privacyButton.click();
  await expectPortfolioBranding(page);
  const dialog = page.getByRole('dialog', { name: 'Privacy' });
  const close = dialog.getByRole('button', { name: 'Close privacy' });
  const allow = dialog.getByRole('button', { name: 'Allow analytics' });
  const decline = dialog.getByRole('button', { name: 'Turn off analytics' });
  await expect(allow).toBeVisible();
  expect(pageViews).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('portfolio.analytics.visitor'))).toBeNull();
  const accessibility = await new AxeBuilder({ page }).include('.privacy-modal').analyze();
  expect(accessibility.violations.map(({ id }) => id)).toEqual([]);

  const measureButton = (button: typeof allow) =>
    button.evaluate((element) => {
      const { width, height } = element.getBoundingClientRect();
      const { padding, fontSize, fontWeight, borderRadius, justifyContent, alignItems, gap } =
        getComputedStyle(element);
      return {
        width,
        height,
        padding,
        fontSize,
        fontWeight,
        borderRadius,
        justifyContent,
        alignItems,
        gap,
      };
    });
  const allowSize = await measureButton(allow);
  expect(await measureButton(decline)).toEqual(allowSize);
  expect(allowSize).toMatchObject({ justifyContent: 'center', alignItems: 'center' });
  expect((await measureButton(close)).width).toBeLessThan(allowSize.width);
  await allow.evaluate((element: HTMLButtonElement) => (element.disabled = true));
  expect(await measureButton(allow)).toEqual(allowSize);
  await allow.evaluate((element: HTMLButtonElement) => (element.disabled = false));

  await close.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(allow).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await allow.click();
  await expect(decline).toBeFocused();
  expect(await measureButton(decline)).toEqual(allowSize);
  await expect(page).toHaveURL(/#projects$/);
  await expect.poll(() => pageViews).toEqual(['projects']);
  await close.click();
  await expect(privacyButton).toBeFocused();
  await page.reload();
  await expect.poll(() => pageViews).toEqual(['projects', 'projects']);
  await privacyButton.click();
  await expect(decline).toBeVisible();
});

test('automation, disabled collection and owner exclusion stay silent', async ({
  page,
  context,
  baseURL,
}) => {
  let requests = 0;
  await page.route('**/api/analytics?action=*', async (route) => {
    requests++;
    await route.continue();
  });
  expect((await page.goto('/privacy/?source=legacy#projects'))?.status()).toBe(200);
  await expect(page).toHaveURL('/?source=legacy#projects');
  await expectPortfolioBranding(page);
  const dialog = page.getByRole('dialog', { name: 'Privacy' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('button', { name: 'Allow analytics' })).toHaveCount(0);
  expect(requests).toBe(0);
  await page.keyboard.press('Escape');
  const privacyButton = page.getByRole('button', { name: 'Privacy', exact: true });
  await expect(privacyButton).toBeFocused();

  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
  const disabledPolicy = page.waitForResponse('**/api/analytics?action=policy');
  await page.reload();
  expect(await (await disabledPolicy).json()).toEqual({ policy: 'disabled' });
  await expect(dialog).toBeHidden();
  await privacyButton.click();
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('button', { name: 'Allow analytics' })).toHaveCount(0);
  expect(requests).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('portfolio.analytics.visitor'))).toBeNull();

  await context.addCookies([{ name: 'portfolio_analytics_excluded', value: 'yes', url: baseURL! }]);
  await page.goto('/?privacy=1#projects');
  await expect(page).toHaveURL('/#projects');
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turn off analytics' })).toHaveCount(0);
  expect(requests).toBe(1);
});
