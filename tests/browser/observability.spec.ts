import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('System Health uses protected measured data and paginates expandable traces', async ({
  page,
  request,
}, info) => {
  test.setTimeout(60_000);
  expect((await request.get('/api/analytics?action=health')).status()).toBe(401);
  expect(await (await request.get('/api/health')).json()).toEqual({ status: 'ok' });
  expect((await request.post('/api/health?action=report', { data: { checks: [] } })).status()).toBe(
    401
  );
  await page.goto('/admin/analytics');
  await page.getByLabel('Admin password').fill('fixture-password-for-browser-tests');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  const nav = page.getByRole('button', { name: 'Open navigation' });
  if (await nav.isVisible()) await nav.click();
  await page
    .getByRole('navigation', { name: 'Intelligence navigation' })
    .getByRole('link', { name: 'System Health', exact: true })
    .click();
  await expect(page).toHaveURL(/#system-health$/);
  const tabs = page.getByRole('navigation', { name: 'System Health sections' });
  await expect(tabs.getByRole('link')).toHaveCount(9);
  await expect(page.getByRole('region', { name: 'Operational KPIs' })).toBeVisible();
  await expect(page.getByText('External monitor is not configured.')).toBeVisible();
  const audit = await new AxeBuilder({ page }).include('.health-workspace').analyze();
  expect(audit.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual(
    []
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('system-health.png'), fullPage: true });

  await tabs.getByRole('link', { name: 'API Performance' }).click();
  const trends = page.getByRole('region', { name: 'Latency and error trends' });
  await expect(trends.getByText('Estimated latency percentiles', { exact: true })).toBeVisible();
  await expect(trends.getByText('Server error rate', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('api-performance.png'), fullPage: true });
  await trends.getByText('View hourly or daily values', { exact: true }).click();
  await expect(trends.getByRole('cell', { name: /^(?:HTTP 5xx )?4%$/ })).toBeVisible();
  const buttons = page.locator('.analytics-filter-buttons button');
  const measured = await buttons.evaluateAll((items) =>
    items.map((item) => {
      const { x, y, width, height } = item.getBoundingClientRect();
      return { x, y, width, height };
    })
  );
  expect(measured[0].width).toBe(measured[1].width);
  expect(measured[0].height).toBe(measured[1].height);
  expect(measured[1].y - measured[0].y - measured[0].height).toBe(8);
  await page.getByLabel('Status category').selectOption('5');
  await page.getByRole('button', { name: 'Apply Filters' }).click();
  await expect(page.getByRole('region', { name: 'HTTP status distribution' })).toContainText('503');

  await tabs.getByRole('link', { name: 'Request Traces' }).click();
  const pagination = page.getByRole('navigation', { name: 'Trace pages' });
  await expect(pagination).toContainText('Showing 1–10 of 13 records');
  await pagination.getByRole('button', { name: 'Next' }).click();
  await expect(pagination).toContainText('Showing 11–13 of 13 records');
  await pagination.getByRole('button', { name: 'First' }).click();
  await expect(pagination).toContainText('Page 1 of 2');
  const detail = page.getByRole('button', { name: 'View trace' }).first();
  await detail.click();
  const modal = page.getByRole('dialog', { name: 'Request trace' });
  await expect(modal.getByRole('button', { name: 'Close request trace' })).toBeFocused();
  await expect(modal.getByRole('heading', { name: 'Span waterfall' })).toBeVisible();
  await expect(modal.getByText('10 ms offset · 12 ms · success')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail).toBeFocused();

  await tabs.getByRole('link', { name: 'Errors' }).click();
  const errors = page.getByRole('region', { name: 'Operational error groups' });
  const timeout = errors.getByRole('row').filter({
    has: page.getByRole('rowheader', {
      name: 'Operation timed out Administrative analytics API · critical',
      exact: true,
    }),
  });
  await expect(timeout).toBeVisible();
  await expect(timeout.locator('td[data-label="Occurrences"]')).toHaveText('1');
  const errorDetails = timeout.getByRole('button', { name: 'Error details' });
  await errorDetails.click();
  const errorModal = page.getByRole('dialog', { name: 'Error details' });
  await expect(errorModal.getByText('Operation timed out', { exact: true })).toBeVisible();
  await expect(errorModal.getByRole('button', { name: 'Related trace' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(errorDetails).toBeFocused();
  await tabs.getByRole('link', { name: 'Incidents' }).click();
  await expect(page.getByText('No incidents recorded in the selected period.')).toBeVisible();
  await tabs.getByRole('link', { name: 'Alerting' }).click();
  await expect(page.getByRole('button', { name: 'Send Test Notification' })).toBeDisabled();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Incident history' })).toBeVisible();
  await tabs.getByRole('link', { name: 'Deployments' }).click();
  await expect(
    page.getByText('No current deployment observation has been recorded.')
  ).toBeVisible();
  await tabs.getByRole('link', { name: 'Resource Usage' }).click();
  await expect(page.getByRole('heading', { name: 'Application-observed usage' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Resource Budget' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Career Gemini budget/ })).toContainText('Critical');
  await expect(page.getByRole('row', { name: /Career Gemini budget/ })).toContainText(
    '0 remaining'
  );
  await expect(page.getByRole('region', { name: 'Monitor coverage' })).toContainText('Unverified');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Storage and provider usage' })).toBeVisible();
  await tabs.getByRole('link', { name: 'Dependencies' }).click();
  await expect(page.getByRole('region', { name: 'AI fallback usage' })).toBeVisible();
});
