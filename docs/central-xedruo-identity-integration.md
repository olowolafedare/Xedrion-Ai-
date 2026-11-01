# Central Xedruo Identity integration

Company slug: `xedrion-ai`.

The `lib/xedruo-identity.ts` bridge is committed on `feat/central-xedruo-identity-integration`. It requires a Supabase client authenticated against the central Xedruo Supabase project, a Google-linked user, an ISO alpha-2 issuing country, and a phone in E.164 format matching the selected calling code. It allocates the permanent central ID server-side, stores the phone without marking it verified, and creates the Xedrion company profile.

This adapter is not yet wired into the Xedrion signup UI. Before enabling it, configure the app's central Supabase client and callback URLs, then add the in-app country/phone onboarding step. Do not redirect users to the Xedruo platform. SMS OTP remains deferred.
