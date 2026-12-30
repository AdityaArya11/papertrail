import { expect, test } from '@playwright/test';

test.describe('PaperTrail Operations Dashboard & Order Tracking E2E', () => {
  test('displays live KPI metrics, Today’s Focus ranking, search, filters, sorting, and pagination', async ({
    page,
  }) => {
    await page.goto('/');

    // Screen 1: KPI summary cards loaded from live Neon-backed API
    await expect(page.getByRole('heading', { name: 'Operations Dashboard' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Total Orders\s*12/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Open Orders\s*11/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Late Orders\s*4/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /At-Risk Orders\s*4/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /On-Hold Orders\s*2/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Delivered Orders\s*1/i })).toBeVisible();

    // Today's Focus section
    const focusSection = page.getByRole('region', {
      name: "Today's Focus priority recommendations",
    });
    await expect(focusSection).toContainText('Top 9 of 9 eligible');
    const focusLinks = focusSection.locator('a[href^="/orders/"]');
    const firstRefs = await focusSection.locator('a.font-semibold').allTextContents();
    expect(firstRefs).toEqual([
      'PT-1010',
      'PT-1012',
      'PT-1001',
      'PT-1002',
      'PT-1007',
      'PT-1008',
      'PT-1003',
      'PT-1011',
      'PT-1006',
    ]);
    await expect(focusLinks.first()).toBeVisible();

    await focusSection.getByRole('button', { name: 'How orders are ranked' }).click();
    await expect(focusSection).toContainText(/order deadlines and stage readiness/i);
    await expect(focusSection).toContainText('2 on-hold orders excluded');
    await expect(focusSection).toContainText('Missing hold reason: PT-1009');

    // Filter by Late via KPI card
    await page.getByRole('button', { name: /Late Orders\s*4/i }).click();
    const tableBody = page.locator('tbody');
    await expect(tableBody.locator('tr')).toHaveCount(4);
    await expect(tableBody).toContainText('PT-1009');
    await expect(tableBody).toContainText('PT-1001');
    await expect(tableBody).toContainText('PT-1010');
    await expect(tableBody).toContainText('PT-1012');

    // Clear filters & test pagination (10 rows per page -> 2 pages for 12 orders)
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByText('Page 1 of 2')).toBeVisible();
    await expect(tableBody.locator('tr')).toHaveCount(10);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    await expect(tableBody.locator('tr')).toHaveCount(2);

    // Sort by SLA due date descending -> PT-1011 (2027-01-22) appears first
    await page.getByRole('button', { name: /SLA Due Date/i }).click();
    await expect(page.getByText('Page 1 of 2')).toBeVisible();
    await expect(tableBody.locator('tr').first()).toContainText('PT-1011');

    // Search by customer name ("priya") preserves both distinct orders PT-1007 and PT-1008
    await page.getByLabel('Search orders by reference or customer').fill('priya');
    await expect(tableBody.locator('tr')).toHaveCount(2);
    await expect(tableBody).toContainText('PT-1007');
    await expect(tableBody).toContainText('PT-1008');

    // Combined filter showing empty state
    await page.getByLabel('Filter by SLA status').selectOption('LATE');
    await expect(page.getByText('No matching orders found')).toBeVisible();
  });

  test('displays order details for PT-1009 legacy hold flag and validates workflow dialog inputs', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('tbody').getByRole('link', { name: 'PT-1009' }).click();

    await expect(page.getByRole('heading', { name: 'PT-1009' })).toBeVisible();
    await expect(page.getByText('Legacy data-quality notice')).toBeVisible();
    await expect(page.getByText(/without a recorded hold reason/i)).toBeVisible();
    await expect(page.getByText('owen.clarke@example.com')).toBeVisible();
    await expect(page.getByRole('button', { name: /Resume to Docs Checked/i })).toBeVisible();

    // Open Resume dialog and verify empty operator validation blocks submission
    await page.getByRole('button', { name: /Resume to Docs Checked/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Review & Confirm/i }).click();
    await expect(dialog.getByText(/Please enter your operator name/i)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // Check PT-1003 normalized email and hold validation
    await page.getByRole('link', { name: /Back to Operations Dashboard/i }).click();
    await page.getByLabel('Search orders by reference or customer').fill('PT-1003');
    await page.locator('tbody').getByRole('link', { name: 'PT-1003' }).click();

    await expect(page.getByRole('heading', { name: 'PT-1003' })).toBeVisible();
    await expect(page.getByText('mei.tanaka@example.com', { exact: true })).toBeVisible();
    await expect(page.getByText('Mei.Tanaka@Example.com', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Put on hold' }).click();
    const holdDialog = page.getByRole('dialog');
    await holdDialog.getByLabel(/Operator Name/i).fill('QA Reviewer');
    await holdDialog.getByRole('button', { name: /Review & Confirm/i }).click();
    await expect(holdDialog.getByText(/hold reason is required/i)).toBeVisible();
    await holdDialog.getByRole('button', { name: 'Cancel' }).click();
  });

  test('customer tracking page works safely on desktop without internal navigation', async ({
    page,
  }) => {
    await page.goto('/tracking');

    // Confirm zero internal dashboard links
    await expect(page.getByRole('link', { name: /Operations/i })).toHaveCount(0);
    await expect(page.locator('header a[href="/"]')).toHaveCount(0);

    // Valid lookup (PT-1001)
    await page.getByLabel(/Order Reference/i).fill('PT-1001');
    await page.getByLabel(/Email Address/i).fill('asha.menon@example.com');
    await page.getByRole('button', { name: 'Track Order' }).click();
    await expect(page.getByText('Your application has been submitted.')).toBeVisible();
    await expect(page.getByText('Police Certificate')).toBeVisible();

    // Wrong email and wrong reference produce identical generic error
    await page.getByLabel(/Order Reference/i).fill('PT-1001');
    await page.getByLabel(/Email Address/i).fill('wrong@example.com');
    await page.getByRole('button', { name: 'Track Order' }).click();
    const wrongEmailAlert = page.getByRole('alert').first();
    await expect(wrongEmailAlert).toBeVisible();
    const wrongEmailText = await wrongEmailAlert.textContent();

    await page.getByLabel(/Order Reference/i).fill('PT-9999');
    await page.getByLabel(/Email Address/i).fill('asha.menon@example.com');
    await page.getByRole('button', { name: 'Track Order' }).click();
    const wrongRefAlert = page.getByRole('alert').first();
    await expect(wrongRefAlert).toBeVisible();
    const wrongRefText = await wrongRefAlert.textContent();
    expect(wrongRefText).toBe(wrongEmailText);

    // Uppercase and trailing whitespace normalization (PT-1003)
    await page.getByLabel(/Order Reference/i).fill('pt-1003');
    await page.getByLabel(/Email Address/i).fill('  MEI.TANAKA@EXAMPLE.COM   ');
    await page.getByRole('button', { name: 'Track Order' }).click();
    await expect(page.getByText('We have received your order.')).toBeVisible();

    // On-hold order hides internal hold reason (PT-1004)
    await page.getByLabel(/Order Reference/i).fill('PT-1004');
    await page.getByLabel(/Email Address/i).fill('lucas.pereira@example.com');
    await page.getByRole('button', { name: 'Track Order' }).click();
    await expect(
      page.getByText('Your order requires additional attention. Please contact our support team.'),
    ).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Passport scan unreadable');

    // Delivered order (PT-1005)
    await page.getByLabel(/Order Reference/i).fill('PT-1005');
    await page.getByLabel(/Email Address/i).fill('sara.haddad@example.com');
    await page.getByRole('button', { name: 'Track Order' }).click();
    await expect(page.getByText('Your document has been delivered.')).toBeVisible();
  });

  test('customer tracking page renders cleanly on mobile viewport without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tracking');

    await page.getByLabel(/Order Reference/i).fill('PT-1001');
    await page.getByLabel(/Email Address/i).fill('asha.menon@example.com');
    await page.getByRole('button', { name: 'Track Order' }).click();
    await expect(page.getByText('Your application has been submitted.')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });

  test('dark mode toggles cleanly and persists across reloads on dashboard and tracking', async ({
    page,
  }) => {
    await page.goto('/');
    const html = page.locator('html');

    await expect(html).not.toHaveClass(/dark/);
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(html).toHaveClass(/dark/);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');

    // Persists across full reload
    await page.reload();
    await expect(html).toHaveClass(/dark/);
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();

    // Also applies on standalone /tracking page
    await page.goto('/tracking');
    await expect(html).toHaveClass(/dark/);
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(html).not.toHaveClass(/dark/);
  });
});
