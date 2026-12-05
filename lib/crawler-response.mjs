/**
 * Read a response body while enforcing a byte limit, including chunked responses.
 * @param {Response} response
 * @param {number} maxBytes
 * @returns {Promise<string>}
 */
export async function readLimitedText(response, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError("The response byte limit must be a non-negative safe integer.");
  }
  if (!response.body) throw new Error("Response body is unavailable.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel("Response exceeded the configured size limit.").catch(() => undefined);
        throw new Error("Response is too large.");
      }

      text += decoder.decode(value, { stream: true });
    }

    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

/** @param {Response} response */
export async function discardResponseBody(response) {
  await response.body?.cancel().catch(() => undefined);
}
