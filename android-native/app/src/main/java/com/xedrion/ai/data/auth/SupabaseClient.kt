package com.xedrion.ai.data.auth

import com.xedrion.ai.BuildConfig

object SupabaseClient {
    val url: String = BuildConfig.SUPABASE_URL.trimEnd('/')
    val anonKey: String = BuildConfig.SUPABASE_ANON_KEY
    val isConfigured: Boolean get() = url.isNotBlank() && anonKey.isNotBlank()
}
