export class RequestBodyError extends Error {
  readonly status: number;

  constructor(message: string, status = 413) {
    super(message);
    this.name = "RequestBodyError";
    this.status = status;
  }
}

/**
 * Parse JSON only after enforcing a byte limit on the incoming stream.
 * This also limits chunked requests that omit Content-Length.
 */
export async function readLimitedJson(
  request: Request,
  maxBytes: number,
): Promise<unknown> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (!Number.isFinite(contentLength) || contentLength < 0) {
      throw new RequestBodyError("Invalid Content-Length header.", 400);
    }
    if (contentLength > maxBytes) {
      throw new RequestBodyError("Request body is too large.");
    }
  }

  if (!request.body) {
    throw new RequestBodyError("Request body is required.", 400);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new RequestBodyError("Request body is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new RequestBodyError("Request body must contain valid JSON.", 400);
  }
}
