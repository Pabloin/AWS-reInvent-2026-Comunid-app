# Passport email recovery

An email address is a private lookup key inside one event and tenant. The public profile ID remains `member-<guest UUID>` so country stamps, messages, photos and encounters keep the same references. Email addresses are trimmed and lowercased; no provider-specific dot or plus rewriting is applied.

When enabled, submitting an email sends a one-use verification link rather than issuing a session. The existing form shows a mail/check indicator and the submitted address. There are no added explanatory paragraphs or screens. The link opens the app and restores the canonical guest with the submitted name, country and role. Its secret stays in the URL fragment, is removed before the API call and is never stored in plaintext on the server. Links expire after 15 minutes and requests for one address are limited to one per minute.

Changing an email in My profile also requires verification. Until verification, the old profile stays unchanged. Removing the verified email removes its recovery lookup. Recovering a profile rotates its guest token, invalidating earlier guest sessions. Existing legacy email profiles can be located only after email ownership is verified. When duplicate legacy email records exist, the oldest is selected; the recovery does not merge multiple guest IDs or their histories.

## Activation

The feature is disabled by default. With it disabled, the existing optional-email guest flow is preserved.

1. Enable `enable_email_passports` in the tenants Terraform root (`us-east-2`). Actions reads `COMUNID_PASSPORT_EMAIL_ENABLED` (default `false`). Keep `COMUNID_PASSPORT_EMAIL_ACTIVE=false` until SES is verified and production sending is approved. This provisions DNS/SES while preserving the existing guest flow. The additional bootstrap permission in `terraform-bootstrap/passport-email-provisioning-policy.json` covers only the four classic SES identity-provisioning APIs in `us-east-2`; it does not change OIDC trust or grant sending access.
2. Review the plan for the `tenants.comunid.app` SES identity, its verification/DKIM DNS records, the narrowly scoped `ses:SendEmail` permission and `PASSPORT_EMAIL_SENDER=noreply@tenants.comunid.app` on the tenants Lambda. The plan reviewer allows only those exact email-related changes and retains the restrictions on other resources and environments.
3. Wait for SES identity and DKIM verification, and request SES production access in `us-east-2`. The account was in the SES sandbox with no verified identities when checked on 2026-11-29. In the sandbox, recipients must also be verified, so recovery is not ready for arbitrary event participants.
4. After verification and production approval, set `COMUNID_PASSPORT_EMAIL_ACTIVE=true`. Run plan-only and then deploy the exact reviewed digest through `tenants.yml`.
5. Verify with a controlled email: create the passport, follow the link, record an encounter, sign out, submit the same email with a changed name/country, and follow the new link. Confirm the ID and encounter history are unchanged; confirm the old link cannot be reused.

No SES production-access request or live email was sent during implementation. No production data was migrated or changed.

## Validation

`backend/test/passport-email.test.mjs` covers ownership verification, expiry, replay prevention, email normalization, stable IDs, preservation of photos/messages/encounters, source-session linking, legacy lookup, event isolation and request throttling. Existing application and deployment-guard tests also run unchanged except for the new narrowly scoped email rollout tests.
