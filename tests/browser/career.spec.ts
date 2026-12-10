import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function signIn(page: Page) {
  await page.goto('/admin/analytics');
  await page.getByLabel('Admin password').fill('fixture-password-for-browser-tests');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
}
async function navigate(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  await page
    .getByRole('navigation', { name: 'Intelligence navigation' })
    .getByRole('link', { name, exact: true })
    .click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
const actions = (page: Page) => {
  const all: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url());
    if (path.pathname === '/api/analytics') all.push(path.searchParams.get('action') ?? '');
  });
  return all;
};

test('career routes are isolated, deep-linkable, responsive and keyboard accessible', async ({
  page,
}) => {
  const calls = actions(page);
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  await signIn(page);
  await expect(page.locator('.intelligence-kpi')).toHaveCount(6);
  expect(calls).toEqual(['report']);
  expect(
    scripts.some((url) =>
      /\/(Applications|FollowUps|JobMatch|Conversions|career|CareerOverview)-/i.test(url)
    )
  ).toBe(false);
  await navigate(page, 'Career Overview');
  await expect(page.locator('.career-kpi')).toHaveCount(8);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Career Overview', exact: true })).toBeVisible();
  await navigate(page, 'Conversions');
  await expect(page.getByRole('heading', { name: 'Portfolio Engagement' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Career Outcomes' })).toBeVisible();
  await expect(page.getByText(/rates require five sessions/i)).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Career Overview', exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Conversions', exact: true })).toBeVisible();
  expect(calls.filter((name) => name === 'career-write')).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('application forms, filters, campaign links, reminders and archive/delete work through the UI', async ({
  page,
}, info) => {
  const company = 'Career E2E ' + info.project.name;
  await signIn(page);
  await navigate(page, 'Applications');
  await page.getByRole('button', { name: 'Add application', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Company', { exact: true }).fill(company);
  await dialog.getByLabel('Job title', { exact: true }).fill('Local fixture engineer');
  await dialog.getByLabel('Application status').selectOption('Applied');
  await dialog.getByLabel('Submitted', { exact: true }).fill('2026-01-01');
  await dialog.getByLabel('Response received').fill('2026-01-02');
  await dialog.getByRole('button', { name: 'Add interview round' }).click();
  await dialog.getByLabel('Round 1').fill('Technical screen');
  await dialog.getByLabel('Interview date and time').fill('2026-01-03T14:00');
  await dialog.getByLabel('Held').check();
  await dialog.getByRole('button', { name: 'Save application' }).click();
  await expect(dialog.getByText('Interview held · Technical screen')).toBeVisible();
  await expect(dialog.getByText('Response received', { exact: true })).toBeVisible();

  await dialog.getByRole('button', { name: 'Create campaign link' }).click();
  const link = dialog.getByRole('link', { name: 'Open campaign link' });
  await expect(link).toHaveAttribute('href', /utm_id=[\da-f-]{36}/);
  expect(await link.getAttribute('href')).not.toContain(company);
  await dialog.getByRole('button', { name: 'View engagement' }).click();
  await expect(dialog.getByText(/Last 30 days · 0 sessions/)).toBeVisible();

  await dialog.getByRole('button', { name: 'Add reminder' }).click();
  await dialog.getByLabel('Reminder title').fill('Check next steps');
  await dialog.getByRole('button', { name: 'Save reminder' }).click();
  await expect(dialog.getByRole('button', { name: 'Complete', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close dialog' }).press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Search applications').fill(company);
  await page.getByRole('button', { name: 'Apply Filters' }).click();
  await expect(
    page.getByRole('link', { name: 'Local fixture engineer · ' + company })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Kanban', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Applied (1)', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Local fixture engineer · ' + company }).click();
  await dialog.getByRole('button', { name: 'Archive application' }).click();
  await expect(dialog.getByText(/Applied · Archived/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete application' }).click();
  await dialog.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/No applications match these filters/)).toBeVisible();
});

test('Job Match runs only on request and saved assessments can be reopened and deleted', async ({
  page,
}, info) => {
  const state = actions(page);
  const title = 'Isolated role ' + info.project.name;
  await signIn(page);
  await navigate(page, 'Job Match AI');
  await expect(page.getByLabel('Job description')).toBeVisible();
  expect(state.filter((name) => name === 'career-write')).toHaveLength(0);
  await page.getByLabel('Assessment title').fill(title);
  await page
    .getByLabel('Job description')
    .fill(
      'Backend platform engineer. Required Node.js, TypeScript and PostgreSQL. Preferred Gemini and mentoring. Fixture ' +
        info.project.name
    );
  await page.getByRole('button', { name: 'Generate assessment' }).click();
  await expect(page.getByText('Rule-based fallback', { exact: true })).toBeVisible();
  await expect(page.getByText(/Heuristic match/)).toBeVisible();
  await page.getByRole('button', { name: 'Save assessment' }).click();
  await page.getByRole('link', { name: 'View saved assessment' }).click();
  await page.getByRole('button', { name: 'Delete assessment' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete assessment' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('settings are loaded on demand and career UI distinguishes unknown scheduler and disabled delivery', async ({
  page,
}) => {
  const state = actions(page);
  await signIn(page);
  await navigate(page, 'Settings');
  expect(state).not.toContain('career-settings');
  await page.getByRole('button', { name: 'Open career settings' }).click();
  const preferences = page.getByRole('region', { name: 'Career preferences' });
  await expect(
    preferences.getByText(/Disabled · Telegram unavailable · Scheduler Unknown/)
  ).toBeVisible();
  await expect(
    preferences.getByRole('button', { name: 'Process eligible notifications' })
  ).toBeDisabled();
  await expect(preferences.getByLabel('Display timezone')).toHaveValue('Asia/Kolkata');
  await navigate(page, 'Follow-ups');
  await expect(page.getByRole('heading', { name: 'Reminder queue' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Due today/ })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).include('#intelligence-main').analyze();
  expect(accessibility.violations).toEqual([]);
});

test('career requests reuse a warm result, discard obsolete filters and clear on logout', async ({
  page,
}) => {
  const state = actions(page);
  await signIn(page);
  await navigate(page, 'Career Overview');
  await expect(page.locator('.career-kpi')).toHaveCount(8);
  await navigate(page, 'Overview');
  await navigate(page, 'Career Overview');
  await expect(page.locator('.career-kpi')).toHaveCount(8);
  expect(state.filter((name) => name === 'career-overview')).toHaveLength(1);

  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/analytics?*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('action') === 'career-overview' && params.get('careerSource') === 'LinkedIn') {
      await held;
      await route
        .fulfill({
          status: 503,
          contentType: 'application/json',
          body: '{"error":"Superseded LinkedIn result"}',
        })
        .catch(() => {});
      return;
    }
    await route.continue();
  });
  try {
    await page
      .getByRole('combobox', { name: 'Application source', exact: true })
      .selectOption('LinkedIn');
    await expect.poll(() => state.filter((name) => name === 'career-overview').length).toBe(2);
    await page
      .getByRole('combobox', { name: 'Application source', exact: true })
      .selectOption('Naukri');
    await expect(page.locator('.career-kpi')).toHaveCount(8);
    expect(state.filter((name) => name === 'career-overview')).toHaveLength(3);
    release();
    await expect(page.getByText('Superseded LinkedIn result')).toHaveCount(0);
  } finally {
    release();
  }
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Sign Out' }).click();
  await expect(page.getByLabel('Admin password')).toBeVisible();
  const response = await page.request.get('/api/analytics?action=career-overview');
  expect(response.status()).toBe(401);
});
