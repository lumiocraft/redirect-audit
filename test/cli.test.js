import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { startServer } from "./server.js";

const execFileAsync = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const binary = path.join(here, "..", "bin", "redirect-audit.js");

let server;

before(async () => {
  server = await startServer();
});

after(async () => {
  await server.close();
});

// The test server runs in this process, so the child has to be started
// asynchronously: a blocking spawn would freeze the server it is calling.
async function run(args) {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [binary, "--timeout", "3000", ...args]);
    return { status: 0, stdout, stderr };
  } catch (error) {
    return { status: error.code ?? 1, stdout: error.stdout || "", stderr: error.stderr || "" };
  }
}

test("--json prints the crawl result", async () => {
  const result = await run([`${server.url}/`, "--json"]);
  const parsed = JSON.parse(result.stdout);
  assert.ok(parsed.pagesCrawled >= 5, `crawled ${parsed.pagesCrawled}`);
  assert.ok(parsed.broken.some((entry) => entry.url.endsWith("/broken")));
});

test("--fail-on broken exits 1", async () => {
  const result = await run([`${server.url}/`, "--fail-on", "broken"]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /broken \(1\)/);
});

test("a clean page exits 0 even with --fail-on any", async () => {
  const result = await run([`${server.url}/a`, "--fail-on", "any"]);
  assert.equal(result.status, 0);
});

test("an unreachable seed exits 2", async () => {
  const result = await run(["http://127.0.0.1:1/"]);
  assert.equal(result.status, 2);
});

test("a bad argument exits 2", async () => {
  const result = await run(["not a url"]);
  assert.equal(result.status, 2);
});
