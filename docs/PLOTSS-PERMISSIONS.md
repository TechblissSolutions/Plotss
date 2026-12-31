# Plotss permissions through Phase 2

## Post-8 local permissions

| Action | Authorized actor and enforcement |
| --- | --- |
| Select agency workspace | A verified owned Supabase session with an active primary or accepted staff seat. The database binds selection to that session and Plotss account, rechecks seat status and keeps personal capabilities independent. |
| Manage another session | An active Supabase identity can list and revoke its own Plotss sessions after any required authenticator step-up. The next protected request rejects a revoked session. |
| Preview a Studio draft | A current project member with an unexpired grant for the exact draft revision. Removal, closure, revocation or revision changes stop the preview. |
| Read a local simulated publication | Local visitors can see the approved public projection when the Studio switch and loopback issuer are active. Draft identifiers, metrics and private asset keys stay out of the projection. |
| Read or edit pipeline and filters | The current agency context limits eligible leads. Only owners and assigned staff access the associated activity. The mutation rechecks the assignment and pipeline versions, and each stored filter belongs to one account and agency. |

## Phase 4 listing drafts and moderation

| Action | Authorized actors | Enforcement |
| --- | --- | --- |
| Save or edit a private listing draft | Existing personal seller or active agency member with inventory permission | The Plotss session identifies the actor. The service-only writer repeats inventory checks and atomically records the property, contact and validated staged files. Public reads and the listing review queue omit the seller draft. |
| Submit a seller draft or correct a rejected listing | Existing authorized listing manager | The writer checks the current row and clears the private draft marker when moving the offer to pending. The original file references remain attached. |
| Approve or reject a listing | Separate platform reviewer | The server rejects a decision on the reviewer's own personal or agency offer. The decision subsequently checks the row status and current review and asking revisions before recording a successful audit event. |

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

## Phase 1C availability and evidence

| Action | Authorized actors | Current database boundary |
| --- | --- | --- |
| See availability and applicable area review | Anyone with access to the public offer | Search and map use the same eligibility/freshness predicate before pagination. Public summaries contain attribution by seller or agency, statement time and the reviewed area, evidence category and decision date when applicable. |
| Confirm, pause, restore or permanently close inventory | Active personal seller for their own listing, agency owner or active staff with inventory access | The availability mutation resolves the actor, locks the listing and requires the expected offer revision and last event. A prior confirmation cannot reopen a closed property. Restoring inventory leaves each appointment awaiting its separate confirmation. |
| Ask for or accept an update | Active buyer with their own eligible enquiry | At most one pending request per buyer and listing. An existing enquiry and assignment are reused. Contact consent, unlocks and the original quote stay in their existing records. A new buyer starts an editable enquiry draft. |
| See and coordinate a waiting enquiry | Personal seller, agency owner or currently assigned staff within their lead permissions | The inbox follows the current assignment. An assigned-only teammate may coordinate visits using existing visit permissions. Inventory actions stay restricted to the listing owner or agency inventory team. |
| Attach, replace or detach area evidence | The same current personal or agency inventory holder | The attachment write checks the current document and exact Storage version. The private upload must belong to the actor's folder. Replacing or detaching evidence invalidates the affected public match and retains the historical decision. |
| Review an area or get a new review download | An active platform admin without ownership or agency interest in the listing | Review and signing use the request session. A review verifies the current listing and evidence revisions under lock. Signed URLs have a five-minute lifetime. Complaint attachments have their separate review path. |
| Submit a discrepancy or apply a correction | Visitors may report. Current admins review reports and moderate corrections. | Complaint records and notes are private. A discrepancy report leaves the public claim and the listing position unchanged until an authorized correction. |

## Phase 2 matching

| Action | Authorized actors | Current database boundary |
| --- | --- | --- |
| Preview an unsaved requirement | Visitors and signed-in users | The public preview validates a bounded criterion schema and evaluates current public inventory. It writes no requirements, lead or contact event. |
| Read, save, change, pause or remove a named requirement | Active buyer who owns the requirement | Owner-only RLS and current buyer capability guard reads. A session RPC scopes mutations by account and checks the expected revision. The older generic requirement retains its original data contract. |
| Read saved results, counts or comparisons | Active owner of the selected requirement | The database derives the current internal account from the session. The same check applies to viewport counts and selected listings. Agency access grants no authority over another buyer's requirements. |
| Ask a question after matching | Active buyer through the existing enquiry flow | Drafting is an application step. The existing enquiry transaction requires explicit contact consent and current terms, reconciles retries and keeps the original appointment history. |
