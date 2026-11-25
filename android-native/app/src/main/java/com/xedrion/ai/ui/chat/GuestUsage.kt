package com.xedrion.ai.ui.chat

internal const val GUEST_DAILY_MESSAGE_LIMIT = 10

internal data class GuestUsage(
    val day: String,
    val count: Int,
)

internal fun guestUsageForDay(
    savedDay: String?,
    savedCount: Int,
    currentDay: String,
): GuestUsage {
    val count = if (savedDay == currentDay) {
        savedCount.coerceIn(0, GUEST_DAILY_MESSAGE_LIMIT)
    } else {
        0
    }

    return GuestUsage(day = currentDay, count = count)
}

internal fun nextGuestUsage(
    usage: GuestUsage,
    currentDay: String,
): GuestUsage? {
    val current = if (usage.day == currentDay) {
        usage
    } else {
        GuestUsage(day = currentDay, count = 0)
    }

    if (current.count >= GUEST_DAILY_MESSAGE_LIMIT) return null

    return current.copy(count = current.count + 1)
}
