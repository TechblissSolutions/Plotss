# Plotss permissions through Phase 0D

Plotss resolves the signed-in provider identity to the same internal account UUID. One active or suspended team membership can hold an agency seat. Personal buyer and seller permissions stay on the account. A verified legacy owner needs both explicit agency ownership and a matching active capability before owning the team. Ambiguous legacy agency ownership goes to platform admin review.

| Actor and action | Before Phase 0C | Server and database enforcement | Verification |
| --- | --- | --- | --- |
| Visitor reads inventory | Approved listings and public photos | Existing public listing and Storage policies | Public and pending listing checks |
| Buyer reads an enquiry | Own enquiries | Current account UUID and active profile in existing RLS | Buyer session and cross-account query |
| Seller manages personal inventory | Independent ownership via `owner_id` | Listing guard scopes ownership to rows without agency attribution | Personal listing through joining and leaving |
| Agency owner invites | Admin attached staff. Self-service stopped at a message. | Owner RPC looks up a unique verified account privately. Sending records an invitation with no membership grant. | Invite, duplicate, cancel, expiration and wrong recipient cases |
| Invitee accepts or declines | No explicit recipient decision | Enforced recipient, agency, inviter, account status, expiry and single-agency checks in the database transaction | Direct API and browser acceptance |
| Owner manages agency | Existing agency capability was shared across staff | Explicit owner membership allows team management, inventory and incoming enquiry assignment within the active agency | Owner and peer checks |
| Staff manages inventory | Agency capability included whole inventory | Explicit inventory permission for agency listings and agency edits | Inventory allow and deny through user sessions |
| Staff reads buyer contact | Shared agency lead read | Owner or current assignee through enquiry RLS and scoped inbox projection. Core assignment and ownership checks run within database mutations. | Reassign, retain old session and verify denied read |
| Owner revokes a member or member leaves | Admin changed the capability | Membership transaction preserves personal permissions and returns open assignments to the owner. Audit records preserve prior assignment. | Revocation, re-invitation and personal capability checks |
| Agency document access | Uploader folder and admin rules could outlive agency membership | Resolve attached private file to its listing. Agency owners and current inventory staff require active membership. Assignee status alone grants no document rights. | File download before and after loss of access |
| Platform admin recovery | Existing role and client administration | Admin can establish a verified owner and manage an explicit agency role. Existing platform lead access remains scoped to existing policies. | Legacy ambiguity and admin recovery fixtures |

## Phase 0D marketplace actions

| Action | Authorized actors | Current database boundary |
| --- | --- | --- |
| Unlock or revisit listing contact | Active buyer with a public, available listing | The unlock belongs to that buyer. Recipients cannot read the event or use it to get the buyer's details. |
| Submit callback or visit and read buyer history | Active buyer with a verified Plotss session | The buyer consents to sharing their account phone. A transactional submission key and terms version protect writes. Only the buyer reads the public timeline for their requests. |
| Read lead and change a visit | Eligible personal seller, active agency owner or current assigned member | Session-scoped lookup checks current access and the visit and assignment versions. The buyer can revise or cancel their own visit. Agency staff retain existing inventory and Storage boundaries. |
| Reassign a lead and return it to the owner queue | Active agency owner or authorized membership lifecycle operation | A future open visit stays assigned or returns to the owner queue even when its internal sales stage is closed. Visit state and history survive the handoff. |
| Edit, moderate or permanently close inventory | Authorized personal or agency inventory holder for edits and closure. Platform moderation retains its own checks. | The guarded writer commits listing, contact and document references together. Closure makes the listing unavailable and cancels future visits with buyer-visible history. |
