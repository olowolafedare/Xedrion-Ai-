/**
 * @typedef {{ status: string, next_crawl_at: Date | string }} CrawlSeedState
 */

/**
 * A seed is eligible for refresh only when it is new or its previous
 * successful/failed crawl is due. Queued and processing work must not be
 * reset by the daily cron seed list.
 *
 * @param {CrawlSeedState | undefined} existing
 * @param {number} [now]
 * @returns {boolean}
 */
export function isCrawlSeedDue(existing, now = Date.now()) {
  if (!existing) return true;
  if (existing.status !== "done" && existing.status !== "failed") return false;

  const nextCrawlAt = existing.next_crawl_at instanceof Date
    ? existing.next_crawl_at.getTime()
    : Date.parse(existing.next_crawl_at);

  return Number.isFinite(nextCrawlAt) && nextCrawlAt <= now;
}
