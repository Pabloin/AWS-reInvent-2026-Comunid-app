# Passport email recovery

An email address is a private lookup key inside one event and tenant. The public profile ID remains `member-<guest UUID>` so country stamps, messages, photos and encounters keep the same references. Email addresses are trimmed and lowercased; no provider-specific dot or plus rewriting is applied.

When enabled, submitting an email sends a one-use verification link rather than issuing a session. The existing form shows a mail/check indicator and the submitted address. There are no added explanatory paragraphs or screens. The link opens the app and restores the canonical guest with the submitted name, country and role. Its secret stays in the URL fragment, is removed before the API call and is never stored in plaintext on the server. Links expire after 15 minutes and requests for one address are limited to one per minute.

Changing an email in My profile also requires verification. Until verification, the old profile stays unchanged. Removing the verified email removes its recovery lookup. Recovering a profile rotates its guest token, invalidating earlier guest sessions. Existing legacy email profiles can be located only after email ownership is verified. When duplicate legacy email records exist, the oldest is selected; the recovery does not merge multiple guest IDs or their histories.

## Activation

The feature is disabled by default. With it disabled, the existing optional-email guest flow is preserved.

1. Enable `enable_email_passports` in the tenants Terraform root (`us-east-2`). Actions reads `COMUNID_PASSPORT_EMAIL_ENABLED` (default `false`). Keep `COMUNID_PASSPORT_EMAIL_ACTIVE=false` until SES is verified and production sending is approved. This provisions DNS/SES while preserving the existing guest flow. The additional bootstrap permission in `terraform-bootstrap/passport-email-provisioning-policy.json` covers only the four classic SES identity-provisioning APIs in `us-east-2`; it does not change OIDC trust or grant sending access.
2. Review the plan for the `comunid.app` SES identity, its verification/DKIM DNS records, the narrowly scoped `ses:SendEmail` permission and `PASSPORT_EMAIL_SENDER=noreply@comunid.app` on the tenants Lambda. The plan reviewer allows only those exact email-related changes and retains the restrictions on other resources and environments.
3. Wait for SES identity and DKIM verification, and request SES production access in `us-east-2`. If the account is in the sandbox, recipients must also be verified; do not activate recovery for arbitrary participants until production access is granted.
4. After verification and production approval, set `COMUNID_PASSPORT_EMAIL_ACTIVE=true`. Run plan-only and then deploy the exact reviewed digest through `tenants.yml`.
5. Verify with a controlled email: create the passport, follow the link, record an encounter, sign out, submit the same email with a changed name/country, and follow the new link. Confirm the ID and encounter history are unchanged; confirm the old link cannot be reused.

## Production rollout — 2026-11-29

SES production access is **GRANTED** in account `442809140287`, region `us-east-2` (case `179599091800182`). The `comunid.app` sender identity is verified and DKIM status is `SUCCESS`. Recovery sends from `noreply@comunid.app`; it is not a mailbox for replies.

`COMUNID_PASSPORT_EMAIL_ENABLED=true` and `COMUNID_PASSPORT_EMAIL_ACTIVE=true` are set in the repository. Commit `4f3ff39b9ce95fadd031c4095110165334fdfb6f` was deployed through [GitHub Actions](https://github.com/Pabloin/AWS-reInvent-2026-Comunid-app/actions/runs/46317604092). The rollout added only the reviewed email identity/DNS resources and the exact sender permission/configuration on the tenants API.

Live checks used the SES mailbox simulator and the deployed recovery endpoint. They confirmed successful sending, a stable guest ID across repeated verification with a changed name/country, preservation of encounter and message records, and rejection of a reused link. A separate request through the deployed `/guests` endpoint confirmed HTTP 202 without issuing a session before verification. All temporary check records were removed; existing participant profiles were not changed.

To attach an email to an existing anonymous passport, save the email from that passport's **My profile** session and follow the link. Starting a new passport with an email that has never been associated cannot identify an unrelated anonymous guest ID.

## Validation

`backend/test/passport-email.test.mjs` covers ownership verification, expiry, replay prevention, email normalization, stable IDs, preservation of photos/messages/encounters, source-session linking, legacy lookup, event isolation and request throttling. Existing application and deployment-guard tests also run unchanged except for the new narrowly scoped email rollout tests.
