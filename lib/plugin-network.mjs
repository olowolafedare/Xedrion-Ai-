import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function ipv6ToBigInt(address) {
  let value = address.toLowerCase().split("%")[0];
  if (value.includes(".")) {
    const lastColon = value.lastIndexOf(":");
    const octets = value.slice(lastColon + 1).split(".").map(Number);
    if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
    value = value.slice(0, lastColon + 1) + ((octets[0] << 8) | octets[1]).toString(16) + ":" + ((octets[2] << 8) | octets[3]).toString(16);
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const groups = [...left, ...Array(missing).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((part) => !/^[0-9a-f]{1,4}$/.test(part))) return null;
  return groups.reduce((result, part) => (result << 16n) | BigInt("0x" + part), 0n);
}
function inIpv6Range(value, prefix, bits) {
  return value >> BigInt(128 - bits) === prefix;
}
export function isPrivateAddress(address) {
  const version = isIP(address);
  if (version === 4) {
    const [a,b,c] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 88 && c === 99) || (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113);
  }
  if (version !== 6) return true;
  const value = ipv6ToBigInt(address);
  if (value === null) return true;
  if (value >> 32n === 0xffffn) {
    return isPrivateAddress([
      Number((value >> 24n) & 255n), Number((value >> 16n) & 255n),
      Number((value >> 8n) & 255n), Number(value & 255n),
    ].join("."));
  }
  return value === 0n || value === 1n ||
    inIpv6Range(value, 0x7en, 7) || inIpv6Range(value, 0x3fan, 10) ||
    inIpv6Range(value, 0xffn, 8) || inIpv6Range(value, 0x20010db8n, 32);
}
export function validatePluginServerUrl(raw, maxLength = 2048) {
  if (typeof raw !== "string" || raw.length > maxLength) throw new Error("Enter a valid public HTTPS MCP server URL.");
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid public HTTPS MCP server URL."); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
      host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.includes(":") || isIP(host) !== 0) {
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
