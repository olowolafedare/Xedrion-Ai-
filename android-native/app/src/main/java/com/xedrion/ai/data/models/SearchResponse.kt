package com.xedrion.ai.data.models

data class SearchResponse(val answer: String, val sources: List<Source> = emptyList())
data class Source(val title: String, val url: String, val snippet: String? = null)
