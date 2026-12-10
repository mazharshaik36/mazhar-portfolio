import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function expectAnalyticsBranding(page: Page) {
  await expect(page).toHaveTitle('Portfolio Intelligence | Mazhar Hussain Shaik');
  const favicon = page.locator('head link[rel~="icon"]');
  await expect(favicon).toHaveCount(1);
  await expect(favicon).toHaveAttribute('href', '/analytics-favicon.svg');
  const headingIcon = page
    .locator('main h1 img, .intelligence-brand img')
    .filter({ visible: true })
    .first();
  await expect(headingIcon).toHaveAttribute('src', '/analytics-favicon.svg');
  await expect
    .poll(() => headingIcon.evaluate((icon: HTMLImageElement) => icon.naturalWidth))
    .toBeGreaterThan(0);
}

async function goToWorkspace(page: Page, section: string) {
  const trigger = page.getByRole('button', { name: 'Open navigation' });
  if (await trigger.isVisible()) await trigger.click();
  await page
    .getByRole('navigation', { name: 'Intelligence navigation' })
    .getByRole('link', { name: section, exact: true })
    .click();
}

async function signIntoWorkspace(page: Page) {
  await page.goto('/admin/analytics');
  await page.getByLabel('Admin password').fill('fixture-password-for-browser-tests');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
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

test('Overview shares one bounded report, refreshes explicitly and pauses background requests', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('portfolio-intelligence-preferences', JSON.stringify({ auto: true }));
  });
  const actions: URL[] = [];
  const scripts: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/analytics') actions.push(url);
    if (request.resourceType() === 'script') scripts.push(url.pathname);
  });
  const reportRequests = () => actions.filter((url) => url.searchParams.get('action') === 'report');
  await signIntoWorkspace(page);
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  expect(actions.map((url) => url.searchParams.get('action'))).toEqual(['report']);
  expect(
    scripts.some((script) =>
      /\/(portfolio|Campaigns|Visitors|Insights|Health|AIPortfolio)-/.test(script)
    )
  ).toBe(false);

  await goToWorkspace(page, 'Traffic Sources');
  await expect(page.getByRole('heading', { name: 'Source comparison' })).toBeVisible();
  await goToWorkspace(page, 'Overview');
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  expect(reportRequests()).toHaveLength(1);

  await page.clock.fastForward(16_000);
  await goToWorkspace(page, 'Traffic Sources');
  await expect(page.getByRole('heading', { name: 'Source comparison' })).toBeVisible();
  expect(reportRequests()).toHaveLength(2);
  const refreshed = page.waitForResponse((response) => response.url().includes('fresh=1'));
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect.poll(() => reportRequests().length).toBe(3);
  expect(reportRequests().at(-1)?.searchParams.get('fresh')).toBe('1');
  await refreshed;

  await page.evaluate(() =>
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
  );
  await page.clock.fastForward(90_000);
  expect(reportRequests()).toHaveLength(3);
  await page.evaluate(() =>
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  );

  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/analytics?*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('action') === 'report') await blocked;
    await route.continue();
  });
  try {
    await page.clock.fastForward(31_000);
    await expect.poll(() => reportRequests().length).toBe(4);
    await page.clock.fastForward(60_000);
    expect(reportRequests()).toHaveLength(4);
  } finally {
    release();
  }
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Sign Out' }).click();
  await expect(page.getByLabel('Admin password')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Source comparison' })).toHaveCount(0);
  expect((await page.request.get('/api/analytics?action=report')).status()).toBe(401);
});

test('a slower report for an obsolete date range cannot replace the active Overview', async ({
  page,
}) => {
  await signIntoWorkspace(page);
  const visitors = page.getByRole('heading', { name: 'Unique visitors' }).locator('..');
  await expect(visitors).toBeVisible();
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let finishObsolete!: () => void;
  const obsoleteFinished = new Promise<void>((resolve) => {
    finishObsolete = resolve;
  });
  await page.route('**/api/analytics?*', async (route) => {
    const url = new URL(route.request().url());
    const range = url.searchParams.get('range');
    if (url.searchParams.get('action') !== 'report' || !['30d', '90d'].includes(range ?? '')) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const data = await response.json();
    if (range === '30d') await held;
    data.counts.visitors = range === '30d' ? 123 : 456;
    try {
      await route.fulfill({ response, json: data });
    } catch (error) {
      if (range !== '30d') throw error;
    } finally {
      if (range === '30d') finishObsolete();
    }
  });
  try {
    const obsolete = page.waitForRequest((request) => request.url().includes('range=30d'));
    await page.getByLabel('Date range (IST)').selectOption('30d');
    await obsolete;
    await page.getByLabel('Date range (IST)').selectOption('90d');
    await expect(visitors.locator('strong')).toHaveText('456');
  } finally {
    release();
  }
  await obsoleteFinished;
  await expect(visitors.locator('strong')).toHaveText('456');
});

test('server sign-in guards dashboard and APIs; dashboard supports IST, session details and CSV', async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  await page.clock.install();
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
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expectAnalyticsBranding(page);
  await page.reload();
  await expectAnalyticsBranding(page);
  await expect(
    page.getByRole('heading', { name: 'Overview', exact: true, level: 1 })
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Traffic overview' })).toBeVisible();
  await goToWorkspace(page, 'Settings');
  const settingsPolling = page.getByRole('checkbox', { name: 'Auto-refresh (30s)' });
  await settingsPolling.check();
  await goToWorkspace(page, 'Visitors');
  await expect(page.getByRole('heading', { name: 'Visitor Sessions' })).toBeVisible();
  await page.getByRole('link', { name: 'Individual Events' }).click();
  await expect(page.getByRole('heading', { name: 'Individual Events' })).toBeVisible();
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
  await goToWorkspace(page, 'Settings');
  await settingsPolling.uncheck();
  await page.getByRole('button', { name: 'Exclude this browser' }).click();
  await expect(
    page.getByText('This browser is excluded after sign-out.', { exact: false })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Re-enable tracking for this browser' }).click();
  await expect(
    page.getByText('Signed-in visits from this browser are excluded.', { exact: false })
  ).toBeVisible();
  await goToWorkspace(page, 'Visitors');
  await page.getByRole('link', { name: 'Individual Events' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^portfolio-analytics-.*\.csv$/);
  const csv = await readFile((await file.path())!, 'utf8');
  expect(csv.trim().split('\r\n')).toHaveLength(249);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const result = await new AxeBuilder({ page }).include('.analytics-dashboard').analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
  await goToWorkspace(page, 'Back to Portfolio');
  await expectPortfolioBranding(page);
  await page.getByRole('tab', { name: 'Projects', exact: true }).click();
  await expectPortfolioBranding(page);
  await page.goBack();
  await expectPortfolioBranding(page);
  await page.goBack();
  await expectAnalyticsBranding(page);
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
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
    utmSource?: string;
    utmMedium?: string;
    campaignId?: string;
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
  const campaignId = '11111111-1111-4111-8111-000000000099';
  await page.goto(
    '/?utm_source=linkedin&utm_medium=profile&utm_id=' +
      campaignId +
      '&utm_campaign=ignore-person@example.com'
  );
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
  expect(first).toMatchObject({ utmSource: 'linkedin', utmMedium: 'profile', campaignId });
  await page.getByRole('tab', { name: 'Projects', exact: true }).click();
  await expect
    .poll(() => batches.flatMap(({ events }) => events.map(({ type, section }) => [type, section])))
    .toContainEqual(['project_viewed', 'projects']);
  const beforeReload = batches.flatMap(({ events }) => events).length;
  await page.evaluate(() => history.replaceState(history.state, '', '/#projects'));
  await page.reload();
  await expect
    .poll(() => batches.flatMap(({ events }) => events).length)
    .toBeGreaterThan(beforeReload);
  const newest = batches.at(-1);
  expect(newest?.visitor).toBe(first.visitor);
  expect(newest?.session).toBe(first.session);
  expect(newest).toMatchObject({ utmSource: 'linkedin', utmMedium: 'profile', campaignId });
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

test('workspace navigation preserves the admin session and shared filters on desktop and mobile', async ({
  page,
}, testInfo) => {
  await signIntoWorkspace(page);
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  const chart = page.getByRole('region', { name: 'Traffic overview' });
  await expect(chart).toBeVisible();
  await chart.getByText('View chart data').click();
  await expect(chart.getByRole('table')).toBeVisible();
  await chart.getByText('View chart data').click();
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) {
    await menu.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Portfolio Intelligence' });
    await expect(drawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
  } else {
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    await page.reload();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
  }
  await page.getByLabel('Date range (IST)').selectOption('30d');
  await goToWorkspace(page, 'Visitors');
  await expect(page).toHaveURL(/#visitors$/);
  await expect(page.getByLabel('Date range (IST)')).toHaveValue('30d');
  await expect(page.getByRole('navigation', { name: 'Session pages' })).toContainText(
    'Showing 1–1 of 1 records'
  );
  const details = page.getByRole('button', { name: 'Details', exact: true });
  await details.click();
  const modal = page.getByRole('dialog', { name: 'Session details' });
  await expect(modal.getByRole('button', { name: 'Close session details' })).toBeFocused();
  await expect(modal.getByText('First retained event', { exact: true })).toBeVisible();
  await expect(modal.getByText(/Times show server receipt/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(details).toBeFocused();
  await goToWorkspace(page, 'Engagement');
  await expect(page.getByRole('region', { name: 'Sequential engagement funnel' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Feature engagement' })).toBeVisible();
  await goToWorkspace(page, 'Traffic Sources');
  await expect(page.getByRole('heading', { name: 'Source comparison' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Engagement', exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Traffic Sources', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Traffic Sources', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Source comparison' })).toBeVisible();
  await expect(page.getByLabel('Date range (IST)')).toHaveValue('30d');
  await goToWorkspace(page, 'AI Insights');
  let generated = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).searchParams.get('action') === 'insights') generated++;
  });
  await expect(page.getByRole('button', { name: 'Generate Insights' })).toBeVisible();
  expect(generated).toBe(0);
  await page.getByRole('button', { name: 'Generate Insights' }).click();
  await expect(page.getByText('Insufficient data', { exact: true })).toBeVisible();
  await expect(page.getByText(/At least 20 are required/)).toBeVisible();
  expect(generated).toBe(1);
  await goToWorkspace(page, 'Overview');
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  const audit = await new AxeBuilder({ page }).include('.analytics-dashboard').analyze();
  expect(audit.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual(
    []
  );
  await page.screenshot({ path: testInfo.outputPath('intelligence-overview.png'), fullPage: true });
  await page.evaluate(() => localStorage.setItem('portfolio-theme', 'light'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  const lightAudit = await new AxeBuilder({ page }).include('.analytics-dashboard').analyze();
  expect(
    lightAudit.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])
  ).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('intelligence-overview-light.png'),
    fullPage: true,
  });
});

test('campaign editor keeps private text out of public URLs and supports export, archive, restore and deletion', async ({
  page,
}, testInfo) => {
  await signIntoWorkspace(page);
  await goToWorkspace(page, 'Campaigns');
  const name = 'Fixture campaign ' + testInfo.project.name;
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const modal = page.getByRole('dialog', { name: 'Create campaign' });
  await expect(modal.getByRole('button', { name: 'Close campaign editor' })).toBeFocused();
  await modal.getByLabel('Campaign name').fill(name);
  await modal.getByLabel('Traffic source').selectOption('naukri');
  await modal.getByLabel('Content label').selectOption('profile');
  await modal.getByLabel('Destination section').selectOption('projects');
  await modal.getByLabel('Private description').fill('Private fixture description');
  const preview = new URL(await modal.getByLabel('Shareable portfolio URL').inputValue());
  expect(preview.searchParams.get('utm_source')).toBe('naukri');
  expect(preview.searchParams.get('utm_content')).toBe('profile');
  expect(preview.searchParams.get('utm_id')).toMatch(/^[a-f0-9-]{36}$/);
  expect(preview.hash).toBe('#projects');
  expect(preview.href).not.toContain('Private');
  const buttons = await modal
    .locator('.intelligence-dialog-actions .dialog-action')
    .evaluateAll((elements) =>
      elements.map((button) => {
        const { width, height } = button.getBoundingClientRect();
        return [Math.round(width), Math.round(height)];
      })
    );
  expect(buttons).toEqual([buttons[0], buttons[0], buttons[0]]);
  const audit = await new AxeBuilder({ page }).include('.intelligence-modal').analyze();
  expect(audit.violations.map(({ id }) => id)).toEqual([]);
  await modal.getByRole('button', { name: 'Save campaign' }).click();
  const campaign = page.locator('.intelligence-campaign').filter({ hasText: name });
  await expect(campaign).toBeVisible();
  await campaign.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit campaign' });
  await expect(edit.getByLabel('Private description')).toHaveValue('Private fixture description');
  await edit.getByLabel('Campaign name').fill(name + ' edited');
  await edit.getByRole('button', { name: 'Save campaign' }).click();
  await expect(campaign.getByRole('heading')).toHaveText(name + ' edited');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await pending;
  const rows = await readFile((await file.path())!, 'utf8');
  expect(rows).toContain(name + ' edited');
  expect(rows).not.toContain('Private fixture description');
  await campaign.getByRole('button', { name: 'Archive' }).click();
  await page
    .getByRole('dialog', { name: 'Archive campaign' })
    .getByRole('button', { name: 'Archive campaign' })
    .click();
  await expect(campaign).toBeHidden();
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('archived');
  await expect(campaign).toBeVisible();
  await campaign.getByRole('button', { name: 'Restore' }).click();
  await page
    .getByRole('dialog', { name: 'Restore campaign' })
    .getByRole('button', { name: 'Restore campaign' })
    .click();
  await expect(campaign).toBeHidden();
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('all');
  await campaign.getByRole('button', { name: 'Delete' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete campaign' });
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(campaign.getByRole('button', { name: 'Delete' })).toBeFocused();
  await campaign.getByRole('button', { name: 'Delete' }).click();
  await confirm.getByRole('button', { name: 'Delete campaign' }).click();
  await expect(campaign).toBeHidden();
});

test('warm navigation refreshes a report whose server snapshot has aged out', async ({ page }) => {
  let reports = 0;
  await page.route('**/api/analytics?*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('action') !== 'report') {
      await route.continue();
      return;
    }
    reports++;
    if (reports !== 1) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), updatedAt: Date.now() - 31_000 },
    });
  });
  await signIntoWorkspace(page);
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  expect(reports).toBe(1);
  await goToWorkspace(page, 'Traffic Sources');
  await expect(page.getByRole('heading', { name: 'Source comparison' })).toBeVisible();
  expect(reports).toBe(2);
  await goToWorkspace(page, 'Overview');
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  expect(reports).toBe(2);
});
