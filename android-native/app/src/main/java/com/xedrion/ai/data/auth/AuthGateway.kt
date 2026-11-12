package com.xedrion.ai.data.auth

import com.xedrion.ai.BuildConfig

/** Configuration for the central Xedruo authentication gateway used by Xedrion AI. */
object AuthGateway {
    const val COMPANY_SLUG = "xedrion-ai"

    /** Custom-scheme callback the gateway redirects to after sign-in. It must be registered with the gateway. */
    const val CALLBACK_URL = "xedrion://auth/finish"

    val origin: String = BuildConfig.XEDRUO_AUTH_ORIGIN.trimEnd('/')
    val isConfigured: Boolean get() = origin.isNotBlank()
}
