# Xedrion AI mobile: release guide

The app is a native Expo / React Native app that talks to your existing Next.js backend
(`/api/search`, `/api/media/image`, `/api/feedback`, `/api/account/delete`) and Supabase.

## 1. One-time setup
1. `cd mobile && npm install` (then `npx expo install --fix` to align package versions)
2. Copy `.env.example` to `.env` and fill in the Supabase URL + anon key.
3. In Supabase → Authentication → URL Configuration → Redirect URLs, add: `xedrionai://auth/callback`
4. Deploy the web project so `/api/account/delete`, `/privacy` and `/terms` are live. Set `SUPABASE_SERVICE_ROLE_KEY` on Vercel.
5. Change the app IDs in `app.json` if you don't want `com.xedruo.xedrion`. They cannot change after publishing.
6. `npm i -g eas-cli && eas login && eas init` (this fills `extra.eas.projectId`).
7. Add the same `EXPO_PUBLIC_*` values as EAS environment variables (production).

## 2. Test
`npx expo start`, then open on a phone with Expo Go, or build a dev client: `eas build -p android --profile development`.
Checklist: ask a question (sources show), switch modes, create an image, sign in with Google and email, reopen a chat from History, delete a chat, sign out, delete account.

## 3. Google Play
1. Play Console developer account ($25). Create the app.
2. `eas build -p android --profile production` → produces an `.aab`.
3. First upload manually in Play Console (internal testing), or set up a service account and run `eas submit -p android`.
4. Complete: store listing (512×512 icon, 1024×500 feature graphic, 2+ phone screenshots), privacy policy URL, Data safety form, content rating, target audience, AI-generated-content declaration.
5. New personal accounts: run a closed test with 12+ testers for 14 days before applying for production.

## 4. Apple App Store (iPhone)
1. Apple Developer Program ($99/yr). Create the app in App Store Connect with the bundle ID from `app.json`.
2. `eas build -p ios --profile production`, then `eas submit -p ios` (TestFlight first).
3. Fill in App Privacy ("nutrition labels"), age rating, screenshots (6.9" and 6.5" iPhone), privacy policy URL, support URL.
4. **Sign in with Apple:** Apple guideline 4.8 requires an equivalent privacy-preserving login option when you offer Google sign-in. Add Sign in with Apple (`expo-apple-authentication` + Supabase Apple provider) before submitting to iOS, or remove Google sign-in on iOS.
5. In review notes, give a demo account (email + password) so the reviewer can sign in.

## 5. Policy points already handled
- Account deletion in-app (Profile → Delete account) and on the server.
- Report / feedback control on every AI answer (thumbs-down → reason, including "Harmful or offensive").
- Privacy policy and terms pages (`/privacy`, `/terms`). Have them reviewed for your business before launch.
- No ads in the mobile app (the web ad scripts are not included).
