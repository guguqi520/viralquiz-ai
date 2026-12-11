# Player password recovery

Players can open `password-reset.html` from the account page in all seven supported languages. The same public page is included in Android and iOS build sources. Adding it to source does not update an already distributed store binary.

## Account verification

The page requests a fresh six-digit email sign-in code for an existing account with `create_user: false`. It uses the existing email template and 600-second OTP expiration. It does not register an account, accept a saved login or consume a credential from a URL. After normal OTP verification, a separate authenticated `GET /auth/v1/user` must confirm the same verified email and user ID before the password form appears.

The new authentication state remains in the page closure. The client limits the password-entry window to ten minutes and to the token lifetime, rejects stale asynchronous results, and clears fields and authorization when leaving or restarting the flow. The page never loads analytics, billing or native session-restoration scripts. Password values are not stored, logged, included in URLs or exported by tests.

## Password update

The player enters and confirms a new password of at least 12 characters. An explicit form submission performs the normal authenticated `PUT /auth/v1/user` for that same user. It does not use an administrator key or database password mutation. Server password and MFA policies remain authoritative. A rejected request never counts as a successful change; a lost or ambiguous response is reported as unconfirmed and is not replayed automatically.

Only a confirmed update starts global sign-out and clears the fixed local app-session key. Sign-out failure is reported separately from the successful password change. Global sign-out revokes refresh tokens; already issued access tokens can remain valid until their expiry. The page makes no promise of immediate invalidation on every device.

On 11 December 2026, the project dashboard was read without modification: email OTP was enabled with six digits and a 600-second expiry; Secure password change was enabled; Require current password when updating was disabled. If the project later requires the current password or an additional factor, preserve that requirement and handle the server rejection. Do not disable protection to make recovery pass.

## Delivery and validation

The static build includes and byte-verifies the page, stylesheet, client and locale catalog. It rejects missing page dependencies. Android and iOS allow the route and retain the isolated three-script page. Service-worker caching explicitly excludes the authentication form and its recovery resources.

Offline tests cover account identity, expired or stale verification, concurrent actions, password validation, ambiguous writes, server rejection, sign-out outcomes, localization, public and native delivery, routing and service-worker behavior. These tests do not establish that a real user's password has changed. Live OTP verification and the owner's password submission must be checked separately before repeating authenticated Android acceptance. Password entry and final submission are performed by the owner through the live page, never in chat.

## Primary references

- [Supabase email OTP authentication](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Authenticated user updates](https://supabase.com/docs/reference/javascript/auth-updateuser)
- [Password security](https://supabase.com/docs/guides/auth/password-security)
- [Sign-out scope and token expiry](https://supabase.com/docs/guides/auth/signout)
