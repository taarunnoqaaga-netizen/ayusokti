#!/usr/bin/env node
// Offline smoke tests for the reconstructed Vercel API routes.
// Run from the repository root: node tests/route-smoke.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

const root = process.cwd();
const read = (relative) => fs.readFileSync(path.join(root, relative));
async function loadRoute(relative) {
  const source = read(relative).toString("utf8");
  const url = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  return (await import(url)).default;
}
class MockResponse {
  constructor() { this.headers = {}; this.code = 200; this.body = ""; }
  setHeader(key, value) { this.headers[key] = value; return this; }
  status(code) { this.code = code; return this; }
  send(value) { this.body = Buffer.isBuffer(value) ? value.toString("utf8") : String(value); return this; }
  json(value) { this.body = JSON.stringify(value); return this; }
}
const originalFetch = globalThis.fetch;

try {
  const home = await loadRoute("src/api/home.js");
  globalThis.fetch = originalFetch;
  const homeResponse = new MockResponse();
  await home({ method: "GET" }, homeResponse);
  const expectedHome = gunzipSync(read("archive/current-production.html.gz")).toString("utf8");
  assert.equal(homeResponse.code, 200);
  assert.equal(homeResponse.body, expectedHome);
  assert.ok(homeResponse.body.includes('id="ayusokti-verify-navigation"'));
  console.log("PASS home proxy reproduces the archived live homepage");

  globalThis.fetch = originalFetch;
  const verify = await loadRoute("src/api/verify.js");
  const verifyResponse = new MockResponse();
  await verify({ method: "GET" }, verifyResponse);
  assert.equal(verifyResponse.code, 200);
  assert.equal(verifyResponse.body, read("archive/live-api-snapshots/verify.html").toString("utf8"));
  const verifyWrongMethod = new MockResponse();
  await verify({ method: "POST" }, verifyWrongMethod);
  assert.equal(verifyWrongMethod.code, 405);
  console.log("PASS public verification page and method guard");

  const adminHome = await loadRoute("admin-recovery/api/home.js");
  const adminResponse = new MockResponse();
  await adminHome({ method: "GET" }, adminResponse);
  assert.equal(adminResponse.code, 200);
  assert.equal(
    adminResponse.body,
    gunzipSync(read("archive/admin-dashboard-current.html.gz")).toString("utf8")
  );
  assert.ok(adminResponse.body.includes("adminVerifyForm"));
  const adminWrongMethod = new MockResponse();
  await adminHome({ method: "POST" }, adminWrongMethod);
  assert.equal(adminWrongMethod.code, 405);
  console.log("PASS standalone admin dashboard snapshot and method guard");

  const verifyLink = await loadRoute("src/api/verify-link.js");
  const testToken = "00000000-0000-4000-8000-000000000000";
  const linkResponse = new MockResponse();
  await verifyLink({ method: "GET", query: { token: testToken } }, linkResponse);
  assert.equal(linkResponse.code, 200);
  assert.ok(linkResponse.body.includes(testToken));
  assert.equal(linkResponse.body.includes("TOKEN_PLACEHOLDER"), false);
  console.log("PASS dynamic verification-link token injection");

  const product = await loadRoute("src/api/product-verify.js");
  let productCall;
  globalThis.fetch = async (url, options) => {
    productCall = { url, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ status: "not_verified", verified: false }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  };
  const invalidPhone = new MockResponse();
  await product({ method: "POST", body: { phone: "123" } }, invalidPhone);
  assert.equal(invalidPhone.code, 400);
  const validPhone = new MockResponse();
  await product({ method: "POST", body: { phone: "০১৭০০০০০০০০" } }, validPhone);
  assert.equal(validPhone.code, 200);
  assert.equal(productCall.body.action, "public.product.verify");
  assert.equal(productCall.body.phone, "01700000000");
  console.log("PASS product verification validation and Bengali-digit normalization");

  const linkCheck = await loadRoute("src/api/verify-link-check.js");
  let linkCheckCall;
  globalThis.fetch = async (url, options) => {
    linkCheckCall = { url, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ status: "verified", verified: true }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  };
  const checked = new MockResponse();
  await linkCheck({ method: "POST", body: { token: testToken } }, checked);
  assert.equal(checked.code, 200);
  assert.equal(linkCheckCall.body.action, "public.product.verify.link");
  assert.equal(linkCheckCall.body.token, testToken);
  console.log("PASS verification-link API delegation");
} finally {
  globalThis.fetch = originalFetch;
}
