import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const IPV4_MAPPED_PREFIX = 0xffffn;
const NAT64_PREFIX = 0x64ff9b0000000000000000n;
const NAT64_LOCAL_PREFIX = 0x64ff9b0001n;

function ipv6ToBigInt(address) {
  let value = address.toLowerCase();

  if (value.includes(".")) {
    const lastColon = value.lastIndexOf(":");
    const octets = value.slice(lastColon + 1).split(".").map(Number);

    if (
      octets.length !== 4 ||
      octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
    ) {
      return null;
    }

    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    value = value.slice(0, lastColon + 1) + high + ":" + low;
  }

  const halves = value.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;

  if (
    (halves.length === 1 && missing !== 0) ||
    (halves.length === 2 && missing < 1)
  ) {
    return null;
  }

  const groups = [...left, ...Array(missing).fill("0"), ...right];
  if (
    groups.length !== 8 ||
    groups.some((part) => !/^[0-9a-f]{1,4}$/.test(part))
  ) {
    return null;
  }

  return groups.reduce(
    (result, part) => (result << 16n) | BigInt("0x" + part),
    0n,
  );
}

function inIpv6Range(value, prefix, bits) {
  return value >> BigInt(128 - bits) === prefix;
}

function ipv4FromLow32(value) {
  return [24n, 16n, 8n, 0n]
    .map((shift) => Number((value >> shift) & 255n))
    .join(".");
}

export function isPrivateAddress(address) {
  const version = isIP(address);

  if (version === 4) {
    const [a, b, c, d] = address.split(".").map(Number);

    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0 && d !== 9 && d !== 10) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113)
    );
  }

  if (version !== 6 || address.includes("%")) return true;

  const value = ipv6ToBigInt(address);
  if (value === null) return true;

  // IPv4-mapped IPv6 and the well-known NAT64 prefix carry an IPv4 address.
  if ((value >> 32n) === IPV4_MAPPED_PREFIX) {
    return isPrivateAddress(ipv4FromLow32(value));
  }
  if ((value >> 32n) === NAT64_PREFIX) {
    return isPrivateAddress(ipv4FromLow32(value));
  }

  // The local-use NAT64 prefix must not be used as a public destination.
  if ((value >> 80n) === NAT64_LOCAL_PREFIX) return true;

  // Public IPv6 unicast addresses are allocated from 2000::/3.
  // This also rejects deprecated IPv4-compatible and other non-global forms.
  if ((value >> 125n) !== 1n) return true;

  return (
    inIpv6Range(value, 0x20010000n, 32) || // Teredo
    inIpv6Range(value, 0x200100020000n, 48) || // benchmarking
    inIpv6Range(value, 0x20010003n, 32) || // Automatic Multicast Tunneling
    inIpv6Range(value, 0x2001001n, 28) || // ORCHID
    inIpv6Range(value, 0x2001002n, 28) || // ORCHIDv2
    inIpv6Range(value, 0x2001003n, 28) || // Drone Remote ID entity tags
    inIpv6Range(value, 0x20010db8n, 32) || // documentation
    inIpv6Range(value, 0x2002n, 16) // 6to4
  );
}

export function validatePluginServerUrl(raw, maxLength = 2048) {
  if (typeof raw !== "string" || raw.length > maxLength) {
    throw new Error("Enter a valid public HTTPS MCP server URL.");
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Enter a valid public HTTPS MCP server URL.");
  }

  const host = url.hostname.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.includes(":") ||
    isIP(host) !== 0
  ) {
    throw new Error("Private, local, and IP-address hosts are not allowed.");
  }

  return url;
}

export async function assertPublicHost(url) {
  const records = await lookup(url.hostname, { all: true, verbatim: true });
  if (!records.length || records.some((record) => isPrivateAddress(record.address))) {
    throw new Error("MCP server host resolves to a private or reserved network address.");
  }
}

export async function readLimitedResponseText(response, maxBytes = 2 * 1024 * 1024) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError("Response size limit must be a positive safe integer.");
  }

  const contentLength = response.headers.get("content-length");
  const declaredLength = contentLength === null ? null : Number(contentLength);
  if (declaredLength !== null && Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("MCP server response exceeds the allowed size.");
  }

  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error("MCP server response exceeds the allowed size.");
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

  return new TextDecoder().decode(bytes);
}


export class PluginRequestBodyError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "PluginRequestBodyError";
    this.status = status;
  }
}

/**
 * Parse a JSON request body without buffering more than the route's byte limit.
 * Content-Length is an early rejection hint; the streamed byte count is authoritative.
 */
export async function readLimitedRequestJson(request, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError("Request size limit must be a positive safe integer.");
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new PluginRequestBodyError("Invalid request Content-Length.", 400);
    }
    if (declaredLength > maxBytes) {
      await request.body?.cancel().catch(() => undefined);
      throw new PluginRequestBodyError("Request body exceeds the allowed size.", 413);
    }
  }

  if (!request.body) {
    throw new PluginRequestBodyError("Request body is required.", 400);
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new PluginRequestBodyError("Request body exceeds the allowed size.", 413);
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

  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new PluginRequestBodyError("Request body must be valid UTF-8 JSON.", 400);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new PluginRequestBodyError("Request body must contain valid JSON.", 400);
  }
}
