import test from "node:test";
import assert from "node:assert/strict";
import { isPrivateAddress, validatePluginServerUrl } from "../lib/plugin-network.mjs";

test("blocks private and special-use IPv4 ranges", () => {
  for (const ip of ["0.0.0.1","10.0.0.1","100.64.0.1","127.0.0.1","169.254.1.1","172.16.0.1","192.0.0.8","192.0.2.1","192.88.99.1","192.168.1.1","198.18.0.1","198.51.100.1","203.0.113.1","224.0.0.1","240.0.0.1"]) assert.equal(isPrivateAddress(ip), true, ip);
});
test("allows public IPv4 addresses", () => {
  for (const ip of ["1.1.1.1","8.8.8.8","93.184.216.34"]) assert.equal(isPrivateAddress(ip), false, ip);
});
test("blocks private and special-use IPv6 ranges", () => {
  for (const ip of ["::","::1","fc00::1","fd12:3456::1","fe80::1","ff02::1","2001:db8::1","::ffff:192.168.1.1","::ffff:127.0.0.1"]) assert.equal(isPrivateAddress(ip), true, ip);
});
test("allows public IPv6 addresses", () => assert.equal(isPrivateAddress("2606:4700:4700::1111"), false));
test("accepts only standard-port HTTPS hostnames", () => {
  assert.equal(validatePluginServerUrl("https://mcp.example.com").hostname, "mcp.example.com");
  for (const url of ["http://mcp.example.com","https://127.0.0.1","https://[::1]","https://user:pass@mcp.example.com","https://mcp.example.com:8443","https://service.internal","not a URL"]) assert.throws(() => validatePluginServerUrl(url), url);
});
