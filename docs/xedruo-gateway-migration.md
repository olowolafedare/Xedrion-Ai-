# Sign-in via the shared Xedruo auth gateway

Xedrion AI now signs users in with `lib/xedruo-auth-client.js` (company slug `xedrion-ai`).

- Google: PKCE; Supabase returns to `https://xedrion-ai.vercel.app/auth/finish?code=...` (this app's own origin).
- Xedruo ID + password: `POST /functions/v1/xedruo-auth-gateway/auth/v1/id/login`; the session is stored in this app.
- Access: `POST .../session/validate` -> `granted` or `onboarding_required` (-> `/onboarding`, which calls `.../identity/onboarding`).
- No tokens are ever placed in the URL. The old `xedruo-id-login` function is no longer called by the web app.

Requirements before this works in production:
1. The two migrations in `xedro_platform/database-repo-migrations/` are applied.
2. `xedruo-auth-gateway` is deployed, and the registry row for `xedrion-ai` has `app_origin = https://xedrion-ai.vercel.app`.
3. `https://xedrion-ai.vercel.app/auth/finish` is in Supabase Auth -> Redirect URLs.
4. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set in Vercel.

Not migrated yet: `android-native/` (separate Kotlin sign-in) and `components/XedruoIdentityGate.tsx` (still calls identity RPCs directly).
