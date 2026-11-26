package com.xedrion.ai.data.auth

import com.xedrion.ai.BuildConfig

/** Configuration for the central Xedruo authentication gateway used by Xedrion AI. */
object AuthGateway {
    const val COMPANY_SLUG = "xedrion-ai"

    /** Must equal app_origin of xedrion-ai in xedruo_company_app_registry; sent as the Origin header on gateway calls. */
    const val APP_ORIGIN = "https://xedrion-ai.xedruo.com"

    /**
     * The gateway only accepts https callbacks on the app's own origin. This page (app/auth/mobile on the web
     * project) bounces the result back to the app through xedrion://auth/finish. It must be listed in
     * allowed_callbacks for xedrion-ai in xedruo_company_app_registry.
     */
    const val CALLBACK_URL = "https://xedrion-ai.xedruo.com/auth/mobile"

    val origin: String = BuildConfig.XEDRUO_AUTH_ORIGIN.trimEnd('/')
    val isConfigured: Boolean get() = origin.isNotBlank()
}
