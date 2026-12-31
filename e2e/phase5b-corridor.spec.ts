import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { agencyService, createTeam, localAgencyAccount, userApi } from './support/agency';
import { appPort, LIVE_ENABLED, phase, restrictLiveBrowser, signInLiveBrowser, TEST_PASSWORD } from './support/live-db';

test.skip(!LIVE_ENABLED || phase !== 'phase3' || process.env.PLOTSS_PHASE5B_CAPTURE !== '1', 'Requires the owned Phase 5B production capture run.');
const output = join('docs', 'phase5b-review');

async function prepare(context: BrowserContext) {
  await restrictLiveBrowser(context);
  await context.addInitScript((origin) => { if (location.origin === origin) localStorage.setItem('plotss_consent', 'denied'); }, `http://127.0.0.1:${appPort}`);
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(output, name + '.jpg'), type: 'jpeg', quality: 85, animations: 'disabled',
    mask: [page.locator('a[href^="tel:"], a[href*="wa.me"]')] });
}

async function fixtures() {
  const service = agencyService();
  const [buyer, seller, reviewer] = await Promise.all([
    localAgencyAccount('Synthetic corridor buyer'), localAgencyAccount('Synthetic corridor seller'), localAgencyAccount('Synthetic corridor reviewer'),
  ]);
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id)).error).toBeNull();
  expect((await service.from('profiles').update({ phone: '+12025550119' }).eq('id', buyer.id)).error).toBeNull();
  expect((await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', seller.id)).error).toBeNull();
  const team = await createTeam('Synthetic freight agency', seller.id, await userApi(reviewer.email));
  const city = (await service.from('cities').select('id').eq('slug', 'ghaziabad').single()).data!;
  const categories = (await service.from('categories').select('id,slug').in('slug', ['warehousing', 'industrial'])).data!;
  const key = randomUUID().slice(0, 8);
  const locality = `Fictional freight corridor ${key}`;
  const photo = '/corridor/corridor.webp';
  const properties = await service.from('properties').insert([
    ...['Loading court warehouse', 'Freight gate warehouse'].map((title, index) => ({
      slug: `corridor-warehouse-${key}-${index}`, title, owner_id: seller.id, broker_id: team,
      city_id: city.id, category_id: categories.find(item => item.slug === 'warehousing')!.id, micro_market: locality,
      price: 25 + index, area_value: 20000, area_unit: 'sqft', chargeable_area_sqft: 20000, asking_basis: 'per_sqft', billing_period: 'month',
      listing_type: 'rent', status: 'live', hero_image: photo, gallery: [photo, '/corridor/corridor-small.webp'], lat: 28.64 + index / 100, lng: 77.46,
      details: { warehouse_spec: { usable: { value: '18000', unit: 'sqft' }, approach: { value: '7.5', unit: 'm' }, docks: 2, other: { status: 'none' } } },
    })),
    { slug: `corridor-plot-${key}`, title: 'Industrial plot beside the corridor', owner_id: seller.id, city_id: city.id,
      category_id: categories.find(item => item.slug === 'industrial')!.id, micro_market: locality, price: 48000000, area_value: 2400, area_unit: 'sqm',
      asking_basis: 'total', listing_type: 'sale', status: 'live', hero_image: photo, lat: 28.67, lng: 77.45,
      details: { land_spec: { offered: { value: '2400', unit: 'sqm' }, price: { amount: '48000000', basis: 'total' }, layout: 'Separate parcels',
        largest: { value: '1200', unit: 'sqm' }, approach: { value: '7.5', unit: 'm' } } } },
  ]).select('id,slug,title');
  expect(properties.error).toBeNull();
  const [warehouse, other, land] = properties.data!;
  const contacts = await service.from('listing_contacts').insert(properties.data!.map(item => ({ property_id: item.id, name: 'Synthetic lister', phone: '+12025550123' })));
  expect(contacts.error).toBeNull();
  return { service, buyer, seller, reviewer, warehouse, other, land, locality, team };
}

test('real search, compare, gallery, combined draft, consent and agency inbox', async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  await mkdir(output, { recursive: true });
  const f = await fixtures();
  const guest = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await prepare(guest);
  const page = await guest.newPage();
  try {
    for (const width of [360, 390, 768, 954, 1280, 1440]) {
      const height = width === 360 ? 640 : 880;
      await page.setViewportSize({ width, height });
      const requests: string[] = [];
      const observe = (request: { url: () => string }) => requests.push(request.url());
      page.on('request', observe);
      expect((await page.goto('/'))?.ok()).toBe(true);
      const action = page.getByRole('button', { name: 'Search listings', exact: true });
      await expect(action).toBeVisible();
      await shot(page, `home-${width}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 2);
      const box = (await action.boundingBox())!;
      expect(box.y + box.height).toBeLessThan(height);
      expect(requests.filter(url => /illustrative|realistic|inspection/.test(url))).toEqual([]);
      page.off('request', observe);
    }
    const form = page.getByRole('form', { name: 'Find a property' });
    await form.getByLabel('Location', { exact: true }).selectOption('Ghaziabad');
    await form.getByLabel('Property type', { exact: true }).selectOption('Warehousing');
    await form.getByLabel('Transaction', { exact: true }).selectOption('rent');
    await form.getByRole('button', { name: 'Search listings', exact: true }).click();
    await expect(page).toHaveURL(/\/search\?/);
    const result = page.locator(`#search-card-${f.warehouse.id}`);
    await expect(result).toBeVisible();
    await shot(page, 'search-1440');
    await result.getByText('Area and access facts', { exact: true }).click();
    await expect(result.getByText('7.5 m', { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 880 });
    await page.getByRole('button', { name: 'Map View', exact: true }).click();
    await page.getByLabel('Focus on a locality from these results').selectOption(f.locality);
    await expect(page.getByRole('status').filter({ hasText: /matching listings located in this map area/ })).toBeVisible();
    await page.getByRole('button', { name: 'Show matching listings as a list' }).click();
    await expect(page.getByRole('button', { name: 'List View', exact: true })).toBeFocused();
    await result.getByRole('button', { name: 'Compare', exact: true }).click();
    await page.locator(`#search-card-${f.other.id}`).getByRole('button', { name: 'Compare', exact: true }).click();
    await page.locator('#open-compare-modal-btn').click();
    await expect(page.getByRole('dialog', { name: 'Compare listings' })).toBeVisible();
    await expect(page.getByRole('dialog').getByText('Loading warehouse details…')).toHaveCount(0);
    await expect(page.getByRole('dialog').getByRole('link', { name: `Ask about ${f.warehouse.title}` })).toHaveAttribute('href', `/listing/${f.warehouse.slug}?ask=details#enquiry-schedule-form`);
    await shot(page, 'comparison-390');
    await page.keyboard.press('Escape');
    await result.getByRole('link', { name: f.warehouse.title, exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === '/listing/' + f.warehouse.slug);
    await expect(page.getByRole('heading', { level: 1, name: f.warehouse.title, exact: true })).toBeVisible();
    await shot(page, 'warehouse-390');
    await page.getByRole('button', { name: 'Expand photos' }).click();
    await expect(page.getByRole('dialog', { name: 'Listing photography' })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Photo 2 of 2');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Expand photos' })).toBeFocused();
    await page.goto('/listing/' + f.land.slug);
    await expect(page.getByRole('heading', { name: f.land.title, exact: true })).toBeVisible();
    await shot(page, 'land-390');
    await signInLiveBrowser(page, f.buyer.email);
    await page.goto('/dashboard/buyer');
    await shot(page, 'buyer-390');
  } finally { await guest.close(); }

  const exploration = await browser.newContext({ baseURL, viewport: { width: 390, height: 880 },
    recordVideo: { dir: output, size: { width: 390, height: 880 } }, reducedMotion: 'reduce' });
  await prepare(exploration);
  const searchPage = await exploration.newPage();
  const discoveryVideo = searchPage.video()!;
  try {
    await searchPage.goto('/');
    const finder = searchPage.getByRole('form', { name: 'Find a property' });
    await finder.getByLabel('Location', { exact: true }).selectOption('Ghaziabad');
    await finder.getByLabel('Property type', { exact: true }).selectOption('Warehousing');
    await finder.getByLabel('Transaction', { exact: true }).selectOption('rent');
    await finder.getByRole('button', { name: 'Search listings', exact: true }).click();
    const card = searchPage.locator(`#search-card-${f.warehouse.id}`);
    await expect(card).toBeVisible();
    await shot(searchPage, 'search-390');
    await card.getByText('Area and access facts', { exact: true }).click();
    await expect(card.getByText('7.5 m', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: f.warehouse.title, exact: true }).click();
    await expect(searchPage).toHaveURL(url => url.pathname === '/listing/' + f.warehouse.slug);
    await expect(searchPage.getByRole('heading', { level: 1, name: f.warehouse.title, exact: true })).toBeVisible();
    await shot(searchPage, 'warehouse-search-390');
  } finally { await exploration.close(); }
  await discoveryVideo.saveAs(join(output, 'corridor-search.webm'));
  await discoveryVideo.delete();

  const auth = await browser.newContext({ baseURL });
  await prepare(auth);
  let buyerState;
  try {
    const signIn = await auth.newPage();
    await signInLiveBrowser(signIn, f.buyer.email);
    buyerState = await auth.storageState();
  } finally { await auth.close(); }
  const record = await browser.newContext({ baseURL, storageState: buyerState, viewport: { width: 390, height: 880 },
    recordVideo: { dir: output, size: { width: 390, height: 880 } }, reducedMotion: 'reduce' });
  await prepare(record);
  const detail = await record.newPage();
  const video = detail.video()!;
  const readLeads = async () => {
    const result = await f.service.from('enquiries').select('id,kind,message').eq('property_id', f.warehouse.id).eq('buyer_id', f.buyer.id);
    expect(result.error).toBeNull();
    return result.data;
  };
  const notes = 'Can a container be unloaded after 6 pm?';
  try {
    await detail.goto('/listing/' + f.warehouse.slug);
    const inspection = detail.getByRole('region', { name: 'Sample site inspection' });
    await inspection.getByRole('button', { name: 'Explore sample 3D' }).click();
    await expect(inspection.getByRole('status')).toContainText('Static diagram is active');
    await inspection.getByRole('button', { name: 'Approach road', exact: true }).click();
    await inspection.getByRole('button', { name: 'Ask about this', exact: true }).click();
    const form = detail.getByRole('region', { name: 'Site visit or callback' });
    await expect(form.getByRole('checkbox', { name: 'Approach road and gate', exact: true })).toBeChecked();
    await form.getByRole('checkbox', { name: 'Maintenance and charges', exact: true }).check();
    expect(await readLeads()).toEqual([]);
    await form.getByRole('button', { name: 'Write your own question' }).click();
    const textarea = form.getByRole('textbox', { name: 'Notes or questions' });
    await textarea.fill(notes);
    await form.getByRole('button', { name: 'Guided questions', exact: true }).click();
    await expect(form.getByRole('checkbox', { name: 'Approach road and gate' })).toBeChecked();
    await form.getByRole('button', { name: 'Review enquiry' }).click();
    await expect(textarea).toHaveValue(/narrowest approach and clear gate widths/);
    await expect(textarea).toHaveValue(/maintenance and mandatory additional charges/);
    await expect(textarea).toHaveValue(new RegExp(notes.slice(0, -1)));
    const consent = form.getByRole('checkbox', { name: /Share my account phone/ });
    await expect(consent).not.toBeChecked();
    await expect(form.getByRole('button', { name: 'Request a callback' })).toBeDisabled();
    await shot(detail, 'consent-390');
    expect(await readLeads()).toEqual([]);
    const reviewed = await textarea.inputValue();
    await consent.check();
    await form.getByRole('button', { name: 'Request a callback' }).click();
    await expect(form.getByRole('status')).toContainText('Callback requested.');
    await detail.goto('/dashboard/buyer#enquiries');
    await expect(detail.getByText(notes, { exact: false })).toBeVisible();
    expect(await readLeads()).toEqual([expect.objectContaining({ kind: 'enquiry', message: reviewed })]);
    const inbox = await (await userApi(f.seller.email)).rpc('plotss_lead_inbox', { agency: f.team });
    expect(inbox.error).toBeNull();
    expect(inbox.data).toEqual([expect.objectContaining({ message: reviewed, buyer_phone: '+12025550119' })]);
  } finally { await record.close(); }
  await video.saveAs(join(output, 'guided-enquiry.webm'));
  await video.delete();

  const team = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await prepare(team);
  try {
    const staff = await team.newPage();
    await signInLiveBrowser(staff, f.seller.email);
    await staff.goto('/dashboard/broker');
    await expect(staff.getByText(notes, { exact: false })).toBeVisible();
    await shot(staff, 'agency-1440');
    await staff.setViewportSize({ width: 390, height: 880 });
    await shot(staff, 'agency-390');
    await staff.goto('/dashboard/seller');
    await shot(staff, 'seller-390');
    await staff.setViewportSize({ width: 1440, height: 900 });
    await shot(staff, 'seller-1440');
    await staff.goto('/post-listing');
    await shot(staff, 'draft-1440');
  } finally { await team.close(); }
  const review = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await prepare(review);
  try {
    const staff = await review.newPage();
    await signInLiveBrowser(staff, f.reviewer.email);
    await staff.goto('/admin/verification');
    await shot(staff, 'review-1440');
    await staff.goto('/match');
    await shot(staff, 'matching-1440');
  } finally { await review.close(); }
});

test('both real rendering modes, day to night, roof, land and WebGL recovery', async ({ baseURL }) => {
  test.setTimeout(100_000);
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 950 }, reducedMotion: 'no-preference', hasTouch: true,
    recordVideo: { dir: output, size: { width: 1056, height: 784 } } });
  await prepare(context);
  const page = await context.newPage();
  const video = page.video()!;
  try {
    await page.goto('/');
    const inspection = page.getByRole('region', { name: 'Sample site inspection' });
    await inspection.getByRole('button', { name: 'Explore sample 3D' }).click();
    await expect(inspection.getByRole('status')).toContainText('Illustrative model active');
    await shot(page, 'illustrative-1280');
    await inspection.getByRole('button', { name: 'Space', exact: true }).click();
    await expect(inspection.getByText('18,000 usable out of 20,000 billed sq ft')).toBeVisible();
    await inspection.getByRole('button', { name: 'Realistic view', exact: true }).click();
    await expect(inspection.getByRole('status')).toContainText('Realistic model active');
    await expect(inspection.getByRole('combobox', { name: 'Viewpoint' })).toHaveValue('interior');
    const camera = inspection.getByRole('region', { name: /3D camera/ });
    for (const preset of ['ground', 'dock', 'truck', 'plan', 'interior']) {
      await inspection.getByLabel('Viewpoint').selectOption(preset);
      await camera.scrollIntoViewIfNeeded();
      await expect(camera).toHaveAttribute('data-preset', preset);
    }
    for (const time of ['morning', 'evening', 'daylight']) {
      await inspection.getByLabel('Time of day').selectOption(time);
      await camera.scrollIntoViewIfNeeded();
      await expect(camera).toHaveAttribute('data-lighting', time);
    }
    for (const shadows of ['off', 'high', 'standard']) {
      await inspection.getByLabel('Shadow quality').selectOption(shadows);
      await camera.scrollIntoViewIfNeeded();
      await expect(camera).toHaveAttribute('data-shadows', shadows);
    }
    await inspection.getByRole('combobox', { name: 'Time of day' }).selectOption('night');
    await inspection.getByRole('checkbox', { name: 'Interior lights' }).check();
    await camera.scrollIntoViewIfNeeded();
    await expect(camera).toHaveAttribute('data-fixtures', 'interior');
    await inspection.getByRole('checkbox', { name: 'Interior lights' }).uncheck();
    await inspection.getByRole('checkbox', { name: 'Exterior lights' }).check();
    await camera.scrollIntoViewIfNeeded();
    await expect(camera).toHaveAttribute('data-fixtures', 'exterior');
    await inspection.getByRole('checkbox', { name: 'Interior lights' }).check();
    await inspection.locator('canvas').scrollIntoViewIfNeeded();
    await expect(camera).toHaveAttribute('data-fixtures', 'interior exterior');
    await expect(camera).toHaveAttribute('data-lighting', 'night');
    const intervals = JSON.parse((await camera.getAttribute('data-frame-ms')) || '[]') as number[];
    expect(intervals.length).toBeGreaterThan(0);
    await writeFile(join(output, 'animation-frames.json'), JSON.stringify({ lighting: 'night', intervals }, null, 2));
    await shot(page, 'realistic-night-1280');
    await inspection.getByRole('button', { name: 'Restore roof' }).click();
    await inspection.getByRole('button', { name: 'Lift roof' }).click();
    await inspection.getByRole('button', { name: 'Zoom in' }).click();
    await inspection.getByRole('button', { name: 'Warehouse floor' }).click();
    await expect(inspection.getByText(/Check how the lister measures/)).toBeVisible();
    const offsets = await camera.getAttribute('data-camera-offsets');
    await inspection.getByRole('button', { name: 'Illustrative view' }).click();
    await expect(inspection.getByRole('status')).toContainText('Illustrative model active');
    await expect(camera).toHaveAttribute('data-camera-offsets', offsets!);
    await inspection.getByRole('button', { name: 'Realistic view' }).click();
    await expect(inspection.getByRole('status')).toContainText('Realistic model active');
    await expect(inspection.locator('canvas')).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 880 });
    await inspection.getByRole('button', { name: 'Enable touch orbit and pinch' }).click();
    await camera.scrollIntoViewIfNeeded();
    const bounds = (await camera.boundingBox())!;
    const before = await camera.getAttribute('data-camera-offsets');
    const input = await context.newCDPSession(page);
    const x = Math.round(bounds.x + bounds.width / 2), y = Math.round(bounds.y + bounds.height / 2);
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 46, y: y + 10 }] });
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(camera).not.toHaveAttribute('data-camera-offsets', before!);
    await camera.focus();
    const changed = await camera.getAttribute('data-camera-offsets');
    await page.keyboard.press('ArrowRight');
    await expect(camera).not.toHaveAttribute('data-camera-offsets', changed!);
    await inspection.getByRole('button', { name: 'Reset camera' }).click();
    await expect(camera).toHaveAttribute('data-camera-offsets', '{"yaw":0,"pitch":0,"zoom":1,"x":0,"z":0}');
    await page.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true }));
    await inspection.getByRole('button', { name: 'Fullscreen model' }).click();
    await expect(inspection.getByText(/Fullscreen is unavailable/)).toBeVisible();
    await page.evaluate(() => Reflect.deleteProperty(document, 'fullscreenEnabled'));
    await shot(page, 'inspection-390');
    await page.setViewportSize({ width: 1280, height: 950 });
    await inspection.getByRole('button', { name: 'Access', exact: true }).click();
    await inspection.getByLabel('Viewpoint').selectOption('interior');
    await camera.scrollIntoViewIfNeeded();
    await expect(camera).toHaveAttribute('data-preset', 'interior');
    await expect(camera.locator('.realistic-labels span')).toHaveCount(0);
    await expect(inspection.getByText('7.5 m at the narrowest point')).toBeVisible();
    await inspection.getByRole('button', { name: 'Industrial plot' }).click();
    await inspection.getByRole('button', { name: 'Show total offered' }).click();
    await expect(inspection.getByText('2,400 m² total offered')).toBeVisible();
    await inspection.locator('canvas').scrollIntoViewIfNeeded();
    await shot(page, 'realistic-plot-1280');
    await inspection.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
    await expect(inspection.getByRole('status')).toContainText('3D is unavailable');
    await inspection.getByRole('button', { name: 'Retry 3D' }).click();
    await expect(inspection.getByRole('status')).toContainText('Realistic model active');
    await inspection.getByRole('button', { name: 'Close inspection' }).click();
    await expect(inspection.getByRole('button', { name: 'Explore sample 3D' })).toBeFocused();
  } finally {
    await context.close();
    try {
      await video.saveAs(join(output, 'industrial-inspection.webm'));
      await video.delete();
    } finally { await browser.close(); }
  }
});

test('standalone inspection chooses a real target and protects edited questions', async ({ browser, baseURL }) => {
  const f = await fixtures();
  expect((await f.service.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', f.buyer.id)).error).toBeNull();
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await prepare(context);
  const page = await context.newPage();
  const custom = 'Please confirm how vehicles can reach the gate at noon.';
  try {
    await page.goto('/');
    const inspection = page.getByRole('region', { name: 'Sample site inspection' });
    await inspection.getByRole('button', { name: 'Explore sample 3D' }).click();
    await expect(inspection.getByText(/Static diagram is active/)).toBeVisible();
    await inspection.getByRole('button', { name: 'Entrance gate', exact: true }).click();
    await inspection.getByRole('button', { name: 'Ask about this' }).click();
    await expect(inspection.getByRole('link', { name: 'Open enquiry draft' })).toHaveCount(0);
    await inspection.getByLabel('Choose a property to ask about').selectOption(f.warehouse.slug);
    await inspection.getByRole('link', { name: 'Open enquiry draft' }).click();
    const form = page.getByRole('region', { name: 'Site visit or callback' });
    const note = form.getByRole('textbox', { name: 'Notes or questions' });
    await expect(form.getByText(`Property: ${f.warehouse.title}`, { exact: true })).toBeVisible();
    await expect(form.getByRole('checkbox', { name: 'Gate clearance' })).toBeChecked();
    const filter = form.getByLabel('Question category');
    await filter.selectOption('documents');
    await expect(form.getByRole('checkbox', { name: 'Fire safety documents' })).toBeVisible();
    await expect(form.getByRole('checkbox', { name: 'Gate clearance' })).toHaveCount(0);
    await form.getByRole('button', { name: 'Review enquiry' }).click();
    await expect(note).toHaveValue('What are the clear width and height of the entrance gate?');
    await note.fill(custom);
    await form.getByRole('button', { name: 'Guided questions', exact: true }).click();
    await expect(filter).toHaveValue('documents');
    await form.getByRole('button', { name: 'Clear selection' }).click();
    await form.getByRole('button', { name: 'Review enquiry' }).click();
    await form.getByRole('button', { name: 'Keep edited message' }).click();
    await expect(note).toHaveValue(custom);
    await expect(form.getByText(`${1000 - custom.length} characters remaining`)).toBeVisible();
    const consent = form.getByRole('checkbox', { name: /Share my account phone/ });
    await consent.check();
    await form.getByRole('button', { name: 'Request a callback' }).click();
    const signIn = page.getByRole('dialog');
    await signIn.getByPlaceholder('your@email.com').fill(f.buyer.email);
    await signIn.getByPlaceholder('Your password').fill(TEST_PASSWORD);
    await signIn.getByRole('button', { name: 'Login', exact: true }).click();
    await expect(signIn).toHaveCount(0);
    await expect(form.getByText(/Draft restored/)).toBeVisible();
    await expect(note).toHaveValue(custom);
    await expect(consent).not.toBeChecked();
    await form.getByRole('button', { name: 'Discard draft' }).click();
    await expect(note).toHaveValue('');
    await form.getByRole('button', { name: 'Review enquiry' }).click();
    await expect(form.getByRole('alert')).toHaveText(/Choose a question or write/);
    await note.fill('a'.repeat(999));
    await form.getByRole('button', { name: 'Guided questions', exact: true }).click();
    await form.getByRole('checkbox', { name: 'Approach road and gate' }).check();
    await form.getByRole('button', { name: 'Review enquiry' }).click();
    await expect(form.getByRole('alert')).toHaveText(/exceeds 1,000 characters/);
    await expect(note).toHaveValue('a'.repeat(999));
    const enquiries = await f.service.from('enquiries').select('id').eq('buyer_id', f.buyer.id);
    expect(enquiries.error).toBeNull();
    expect(enquiries.data).toEqual([]);
  } finally { await context.close(); }
});

test('custom-only enquiry reaches the personal seller after a lost response', async ({ browser, baseURL }) => {
  const f = await fixtures();
  const context = await browser.newContext({ baseURL });
  await prepare(context);
  const page = await context.newPage();
  const url = `/listing/${f.land.slug}`;
  const text = 'Who can provide the most recent drainage plan for this parcel?';
  try {
    await signInLiveBrowser(page, f.buyer.email);
    await page.goto(url);
    const form = page.getByRole('region', { name: 'Site visit or callback' });
    await form.getByLabel('Request type').selectOption('callback');
    await form.getByRole('button', { name: 'Write your own question' }).click();
    await form.getByRole('textbox', { name: 'Notes or questions' }).fill(text);
    await form.getByRole('checkbox', { name: /Share my account phone/ }).check();
    let interrupted = false;
    await page.route(`**${url}`, async route => {
      if (interrupted || route.request().method() !== 'POST' || !route.request().headers()['next-action']) return route.fallback();
      interrupted = true;
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort();
    });
    await form.getByRole('button', { name: 'Request a callback' }).evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(form.getByRole('alert')).toContainText('response was interrupted');
    await form.getByRole('button', { name: 'Retry same request' }).click();
    await expect(form.getByRole('status')).toContainText('Callback requested.');
    const rows = await f.service.from('enquiries').select('kind,message').eq('buyer_id', f.buyer.id).eq('property_id', f.land.id);
    expect(rows.error).toBeNull();
    expect(rows.data).toEqual([{ kind: 'enquiry', message: text }]);
    const outsider = await userApi((await localAgencyAccount('Synthetic unrelated buyer')).email);
    expect((await outsider.from('enquiries').select('id').eq('property_id', f.land.id)).data).toEqual([]);
    const seller = await browser.newContext({ baseURL });
    await prepare(seller);
    try {
      const dashboard = await seller.newPage();
      await signInLiveBrowser(dashboard, f.seller.email);
      await dashboard.goto('/dashboard/seller');
      await expect(dashboard.getByText(text, { exact: false })).toBeVisible();
      await shot(dashboard, 'personal-seller-enquiry-1440');
    } finally { await seller.close(); }
  } finally { await context.close(); }
});

test.describe('Phase 5C recovery and inspection', () => {
  test.skip(process.env.PLOTSS_PHASE5C_CAPTURE !== '1', 'Requires the opted-in Phase 5C fixture.');

  test('a lost continuation offers safe re-entry with current terms and fresh consent', async ({ browser, baseURL }) => {
    const f = await fixtures();
    const context = await browser.newContext({ baseURL });
    await prepare(context);
    const page = await context.newPage();
    const message = 'Private buyer draft for the first sign-in.';
    try {
      await page.goto(`/listing/${f.land.slug}?ask=details#enquiry-schedule-form`);
      await page.getByRole('textbox', { name: 'Notes or questions' }).fill(message);
      await page.getByRole('button', { name: 'Sign in to continue' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByPlaceholder('your@email.com').fill(f.buyer.email);
      await dialog.getByPlaceholder('Your password').fill(TEST_PASSWORD);
      await dialog.getByRole('button', { name: 'Login', exact: true }).click();
      await expect(page).toHaveURL(/\/onboarding$/);
      const original = await page.evaluate(() => sessionStorage.getItem('plotss-enquiry-continuation'));
      expect(original).toBeTruthy();
      expect(original).not.toContain(message);
      // A different worker has no entry for this valid-shaped handle.
      await page.evaluate((key) => {
        const value = JSON.parse(sessionStorage.getItem('plotss-enquiry-continuation')!);
        sessionStorage.setItem('plotss-enquiry-continuation', JSON.stringify({ ...value, key }));
      }, randomUUID());
      await page.getByRole('button', { name: 'Skip for now' }).click();
      await page.getByRole('link', { name: 'Return to listing enquiry' }).click();
      const form = page.getByRole('region', { name: 'Site visit or callback' });
      await expect(form.getByText(/That enquiry draft is unavailable/)).toBeVisible();
      await expect(form.getByRole('textbox', { name: 'Notes or questions' })).toHaveValue('');
      await form.getByLabel('Request type').selectOption('callback');
      const consent = form.getByRole('checkbox', { name: /Share my account phone/ });
      await expect(consent).not.toBeChecked();
      await expect(form.getByRole('button', { name: 'Request a callback' })).toBeDisabled();
      expect((await f.service.from('enquiries').select('id').eq('buyer_id', f.buyer.id)).data).toEqual([]);
      await form.getByRole('textbox', { name: 'Notes or questions' }).fill('New request following the interrupted sign-in.');
      await consent.check();
      await form.getByRole('button', { name: 'Request a callback' }).click();
      await expect(form.getByText('Callback requested.')).toBeVisible();
      expect((await f.service.from('enquiries').select('message').eq('buyer_id', f.buyer.id)).data)
        .toEqual([{ message: 'New request following the interrupted sign-in.' }]);
    } finally { await context.close(); }
  });

  test('onboarding restores the exact draft once for the original tab and session', async ({ browser, browserName, baseURL }) => {
    const f = await fixtures();
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    await prepare(context);
    const page = await context.newPage();
    const href = `/listing/${f.land.slug}?ask=details#enquiry-schedule-form`;
    const message = 'Can you confirm the road access for the morning appointment?';
    const rows = async () => (await f.service.from('enquiries').select('message,kind').eq('buyer_id', f.buyer.id)).data;
    try {
      await page.goto(href);
      const form = page.getByRole('region', { name: 'Site visit or callback' });
      const note = form.getByRole('textbox', { name: 'Notes or questions' });
      await note.fill(message);
      await form.getByRole('button', { name: 'Sign in to continue' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(note).toHaveValue(message);
      await form.getByRole('button', { name: 'Sign in to continue' }).click();
      await dialog.getByPlaceholder('your@email.com').fill(f.buyer.email);
      await dialog.getByPlaceholder('Your password').fill(TEST_PASSWORD);
      await dialog.getByRole('button', { name: 'Login', exact: true }).click();
      await expect(page).toHaveURL(/\/onboarding$/);
      const held = await page.evaluate(() => sessionStorage.getItem('plotss-enquiry-continuation'));
      expect(held).toBeTruthy();
      expect(held).not.toContain(message);
      expect(page.url()).not.toContain(message);
      expect(await rows()).toEqual([]);
      const recording = browserName === 'chromium' ? await context.newCDPSession(page) : undefined;
      const frames: { timestamp: number; image: string }[] = [];
      recording?.on('Page.screencastFrame', frame => {
        if (frame.metadata.timestamp !== undefined) frames.push({ image: frame.data, timestamp: frame.metadata.timestamp });
        void recording?.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
      });
      await recording?.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 390, maxHeight: 844 });
      await page.getByRole('button', { name: 'Skip for now' }).click();
      const returnLink = page.getByRole('link', { name: 'Return to enquiry draft' });
      await expect(returnLink).toBeVisible();
      const sibling = await context.newPage();
      await sibling.goto(href);
      await expect(sibling.getByRole('textbox', { name: 'Notes or questions' })).toHaveValue('');
      await sibling.close();
      await page.bringToFront();
      await returnLink.click();
      await expect(form.getByText(/Draft restored/)).toBeVisible();
      await expect(note).toHaveValue(message);
      const consent = form.getByRole('checkbox', { name: /Share my account phone/ });
      await expect(consent).not.toBeChecked();
      await expect(form.getByRole('button', { name: 'Request a callback' })).toBeDisabled();
      expect(await page.evaluate(() => sessionStorage.getItem('plotss-enquiry-continuation'))).toBeNull();
      await mkdir('docs/phase5c-review', { recursive: true });
      await page.screenshot({ path: 'docs/phase5c-review/restored-draft-390.jpg', type: 'jpeg', quality: 88 });
      await consent.check();
      await form.getByRole('button', { name: 'Request a callback' }).click();
      await expect(form.getByText('Callback requested.')).toBeVisible();
      expect(await rows()).toEqual([{ kind: 'enquiry', message }]);
      await recording?.send('Page.stopScreencast');
      if (recording) {
        const directory = 'docs/phase5c-review/restore-frames';
        await mkdir(directory, { recursive: true });
        await Promise.all(frames.map(({ image }, index) => writeFile(`${directory}/${index}.jpg`, Buffer.from(image, 'base64'))));
        await writeFile(`${directory}/timings.json`, JSON.stringify(frames.map(frame => frame.timestamp - frames[0].timestamp)));
        await recording.detach();
      }
      await page.reload();
      await expect(note).toHaveValue('');
    } finally { await context.close(); }
  });

  test('an intentional inspection departure restores Back and the selected parcel', async ({ baseURL }) => {
    const f = await fixtures();
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const dir = 'docs/phase5c-review';
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true,
      recordVideo: { dir, size: { width: 390, height: 844 } }, reducedMotion: 'no-preference' });
    await prepare(context);
    const page = await context.newPage();
    const clip = page.video()!;
    const model = page.getByRole('region', { name: 'Sample site inspection' });
    const camera = model.getByRole('region', { name: /3D camera/ });
    try {
      await page.goto('/');
      await model.getByRole('button', { name: 'Explore sample 3D' }).click();
      await model.getByRole('button', { name: 'Industrial plot', exact: true }).click();
      await model.getByRole('button', { name: 'Realistic view' }).click();
      await expect(model.getByText('Realistic model active', { exact: true })).toBeVisible();
      await model.getByLabel('Time of day').selectOption('evening');
      await model.getByRole('button', { name: 'Parcel A', exact: true }).click();
      await expect(model.getByRole('button', { name: 'Parcel A', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await model.getByRole('button', { name: 'Parcel B', exact: true }).click();
      await expect(model.getByRole('button', { name: 'Parcel A', exact: true })).toHaveAttribute('aria-pressed', 'false');
      await model.getByRole('button', { name: 'Zoom in' }).click();
      const pose = await camera.getAttribute('data-camera-offsets');
      await model.getByRole('button', { name: 'Ask about this' }).click();
      await model.getByLabel('Choose a property to ask about').selectOption(f.land.slug);
      await model.getByRole('link', { name: 'Open enquiry draft' }).click();
      const form = page.getByRole('region', { name: 'Site visit or callback' });
      await expect(form.getByRole('checkbox', { name: 'Contiguous area' })).toBeChecked();
      await expect(form.getByRole('checkbox', { name: /Share my account phone/ })).not.toBeChecked();
      await page.goBack();
      await expect(model.getByRole('button', { name: 'Parcel B', exact: true })).toBeFocused();
      await expect(model.getByRole('button', { name: 'Parcel B', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(model.getByRole('button', { name: 'Parcel B', exact: true })).toBeInViewport();
      await expect(model.getByLabel('Time of day')).toHaveValue('evening');
      await expect(camera).toHaveAttribute('data-camera-offsets', pose!);
      await expect(model.getByLabel('Choose a property to ask about')).toHaveCount(0);
      expect((await f.service.from('enquiries').select('id').eq('property_id', f.land.id)).data).toEqual([]);
      await page.screenshot({ path: `${dir}/inspection-back-restored.jpg`, type: 'jpeg', quality: 86 });
    } finally {
      await context.close();
      try { await clip.saveAs(`${dir}/inspection-back.webm`); await clip.delete(); }
      finally { await browser.close(); }
    }
  });

  test('an unowned tab cannot resume a previous account draft after switching accounts', async ({ browser, baseURL }) => {
    const f = await fixtures();
    const other = await localAgencyAccount('Synthetic alternate buyer');
    expect((await f.service.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', other.id)).error).toBeNull();
    const context = await browser.newContext({ baseURL });
    await prepare(context);
    const page = await context.newPage();
    const address = `/listing/${f.warehouse.slug}?ask=details`;
    try {
      await page.goto(address);
      const note = page.getByRole('textbox', { name: 'Notes or questions' });
      await note.fill('Only the first buyer should be able to review this draft.');
      await page.getByRole('button', { name: 'Sign in to continue' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByPlaceholder('your@email.com').fill(f.buyer.email);
      await dialog.getByPlaceholder('Your password').fill(TEST_PASSWORD);
      await dialog.getByRole('button', { name: 'Login', exact: true }).click();
      await expect(page).toHaveURL(/\/onboarding$/);
      await test.step('switch the actual browser session to the second account', async () => {
        // Simulate the previous browser session ending before the tab clears its recovery handle.
        await context.clearCookies();
        await page.goto('/login', { waitUntil: 'commit' });
        await page.getByPlaceholder('your@email.com', { exact: true }).fill(other.email);
        await page.getByPlaceholder('Your password', { exact: true }).fill(TEST_PASSWORD);
        await page.getByRole('button', { name: 'Login', exact: true }).click();
        await page.waitForURL(/\/dashboard\/buyer$/, { waitUntil: 'commit' });
      });
      await test.step('deny the first account draft without writing an enquiry', async () => {
        await page.goto('/search', { waitUntil: 'commit' });
        await expect(page.getByText(/That enquiry draft is unavailable/)).toBeVisible();
        await page.goto(address, { waitUntil: 'commit' });
        await expect(note).toHaveValue('');
        expect((await f.service.from('enquiries').select('id').eq('property_id', f.warehouse.id)).data).toEqual([]);
      });
    } finally { await context.close(); }
  });

  test('twenty inspection cycles release canvases and recover after failed rendering', async ({ baseURL }) => {
    test.setTimeout(120_000);
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const context = await browser.newContext({ baseURL, viewport: { width: 768, height: 844 }, reducedMotion: 'no-preference' });
    await prepare(context);
    await context.addInitScript(() => {
      const counters = { created: 0, lost: 0, draws: 0 };
      const get = HTMLCanvasElement.prototype.getContext;
      const seen = new WeakSet<HTMLCanvasElement>();
      Object.defineProperty(window, 'inspectionCounters', { value: counters });
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        const result = Reflect.apply(get, this, [kind, ...args]);
        if (result && kind === 'webgl2' && !seen.has(this)) {
          seen.add(this); counters.created++;
          this.addEventListener('webglcontextlost', () => { counters.lost++; });
        }
        return result;
      } as typeof get;
      for (const method of ['drawArrays', 'drawElements', 'drawElementsInstanced'] as const) {
        const draw = WebGL2RenderingContext.prototype[method];
        Object.defineProperty(WebGL2RenderingContext.prototype, method, { value: function (this: WebGL2RenderingContext, ...args: unknown[]) {
          if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('.inspection-canvas')) counters.draws++;
          return Reflect.apply(draw, this, args);
        } });
      }
    });
    const page = await context.newPage();
    const read = () => page.evaluate(() => (window as unknown as { inspectionCounters: { created: number; lost: number; draws: number } }).inspectionCounters);
    try {
      await page.goto('/');
      const model = page.getByRole('region', { name: 'Sample site inspection' });
      const camera = model.getByRole('region', { name: /3D camera/ });
      let failedChunk = false;
      await page.route('**/_next/static/chunks/*.js', async route => {
        if (failedChunk) return route.fallback();
        const response = await route.fetch();
        if ((await response.text()).includes('Inspect the sample site')) { failedChunk = true; await route.abort(); }
        else await route.fulfill({ response });
      });
      await model.getByRole('button', { name: 'Explore sample 3D' }).click();
      await expect(model.getByText(/Inspection controls could not load/)).toBeVisible();
      await model.getByRole('button', { name: 'Retry inspection controls' }).click();
      await expect(model.getByText('Illustrative model active', { exact: true })).toBeVisible();
      await model.getByRole('button', { name: 'Close inspection' }).click();
      const before = await read();
      for (let cycle = 0; cycle < 20; cycle++) {
        await model.getByRole('button', { name: 'Explore sample 3D' }).click();
        await expect(model.getByText('Illustrative model active', { exact: true })).toBeVisible();
        await model.getByRole('button', { name: 'Realistic view' }).click();
        await expect(model.getByText('Realistic model active', { exact: true })).toBeVisible();
        await expect(model.locator('canvas')).toHaveCount(1);
        if (cycle === 0) {
          await model.getByLabel('Time of day').selectOption('night');
          await camera.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
          await expect(model.getByText(/3D is unavailable/)).toBeVisible();
          await model.getByRole('button', { name: 'Retry 3D' }).click();
          await expect(model.getByText('Realistic model active', { exact: true })).toBeVisible();
          await expect(model.getByLabel('Time of day')).toHaveValue('night');
        }
        await model.getByRole('button', { name: 'Close inspection' }).click();
        await expect(model.locator('canvas')).toHaveCount(0);
      }
      await expect.poll(async () => { const count = await read(); return count.created - count.lost; }).toBeLessThanOrEqual(1);
      const after = await read();
      await mkdir('docs/phase5c-review', { recursive: true });
      await writeFile('docs/phase5c-review/context-cycles.json', JSON.stringify({ cycles: 20, before, after, remainingCanvases: 0 }, null, 2));
    } finally { await context.close(); await browser.close(); }
  });
});
