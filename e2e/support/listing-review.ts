import { expect, type Page } from '@playwright/test';
import { userApi } from './agency';

type Listing = { id: string; slug: string };
export const listingDraftsEnabled = process.env.E2E_PLOTSS_LISTING_DRAFTS === '1';

export async function expectListingHidden(buyer: Page, buyerEmail: string, listing: Listing) {
  const account = await userApi(buyerEmail);
  const row = await account.from('properties').select('id').eq('id', listing.id);
  expect(row.error).toBeNull();
  expect(row.data).toEqual([]);
  await buyer.goto(`/listing/${listing.slug}`);
  await expect(buyer.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
  await expect(buyer.locator('#property-detail-page')).toHaveCount(0);
}

export async function expectPrivateListingDraft(reviewer: Page, listing: Listing) {
  await reviewer.goto('/admin/listings?status=all');
  await expect(reviewer.locator(`input[name="id"][value="${listing.id}"]`)).toHaveCount(0);
}

export async function correctRejectedListing(reviewer: Page, seller: Page, buyer: Page, buyerEmail: string, listing: Listing, field: string, correction: string, kind: 'warehouse' | 'plot') {
  const reason = 'Please correct the description before publication.';
  await reviewer.goto('/admin/listings?status=pending');
  const card = reviewer.locator('section:visible').filter({ has: reviewer.locator(`input[name="id"][value="${listing.id}"]`) });
  const moderation = card.locator('form').filter({ has: reviewer.getByRole('textbox', { name: /^Reason if you reject/ }) });
  await moderation.getByRole('textbox').fill(reason);
  await moderation.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(card).toHaveCount(0);
  await expectListingHidden(buyer, buyerEmail, listing);

  await seller.setViewportSize({ width: 390, height: 844 });
  await seller.goto('/dashboard/seller');
  const rejected = seller.locator('article').filter({ has: seller.locator(`a[href="/dashboard/edit/${listing.id}"]`) });
  await expect(rejected.getByText(reason, { exact: false })).toBeVisible();
  await rejected.getByRole('link', { name: 'Fix and resubmit', exact: true }).click();
  await seller.getByLabel(field, { exact: false }).fill(correction);
  await seller.getByLabel(`I checked the ${kind} availability today.`).check();
  await seller.getByRole('button', { name: 'Submit for review', exact: true }).click();
  await expect(seller).toHaveURL(/\/dashboard\/seller$/);
  await expectListingHidden(buyer, buyerEmail, listing);
}
