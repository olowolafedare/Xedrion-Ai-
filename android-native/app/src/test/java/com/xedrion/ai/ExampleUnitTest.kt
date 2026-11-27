package com.xedrion.ai

import com.xedrion.ai.ui.chat.GUEST_DAILY_MESSAGE_LIMIT
import com.xedrion.ai.ui.chat.GuestUsage
import com.xedrion.ai.ui.chat.guestUsageForDay
import com.xedrion.ai.ui.chat.nextGuestUsage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GuestUsageTest {
    @Test
    fun startsAtZeroWhenTheStoredDayIsDifferent() {
        assertEquals(
            GuestUsage(day = "2026-11-25", count = 0),
            guestUsageForDay(
                savedDay = "2026-11-24",
                savedCount = GUEST_DAILY_MESSAGE_LIMIT,
                currentDay = "2026-11-25",
            ),
        )
    }

    @Test
    fun keepsUsageForTheCurrentDayAndClampsInvalidCounts() {
        assertEquals(
            GuestUsage(day = "2026-11-25", count = GUEST_DAILY_MESSAGE_LIMIT),
            guestUsageForDay(
                savedDay = "2026-11-25",
                savedCount = GUEST_DAILY_MESSAGE_LIMIT + 4,
                currentDay = "2026-11-25",
            ),
        )
        assertEquals(
            GuestUsage(day = "2026-11-25", count = 0),
            guestUsageForDay(
                savedDay = "2026-11-25",
                savedCount = -2,
                currentDay = "2026-11-25",
            ),
        )
    }

    @Test
    fun allowsMessagesUpToTheDailyLimit() {
        val usage = GuestUsage(day = "2026-11-25", count = GUEST_DAILY_MESSAGE_LIMIT - 1)

        assertEquals(
            GuestUsage(day = "2026-11-25", count = GUEST_DAILY_MESSAGE_LIMIT),
            nextGuestUsage(usage, "2026-11-25"),
        )
    }

    @Test
    fun blocksAdditionalMessagesUntilTheDayChanges() {
        val exhausted = GuestUsage(day = "2026-11-24", count = GUEST_DAILY_MESSAGE_LIMIT)

        assertNull(nextGuestUsage(exhausted, "2026-11-24"))
        assertEquals(
            GuestUsage(day = "2026-11-25", count = 1),
            nextGuestUsage(exhausted, "2026-11-25"),
        )
    }
}
