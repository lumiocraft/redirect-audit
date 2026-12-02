import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { crawl, extractLinks, follow, sameOrigin } from "../src/crawl.js";
import { startServer, startSimpleServer } from "./server.js";

let server;

before(async () => {
  server = await startServer();
});

after(async () => {
  await server.close();
});

test("extractLinks resolves relative hrefs and drops the rest", () => {
  const links = extractLinks(
    '<a href="/one">1</a><a href="two">2</a><a href="mailto:x@y.z">m</a><a href="#top">t</a>',
    "https://example.com/dir/page"
  );
  assert.deepEqual(links.sort(), ["https://example.com/dir/two", "https://example.com/one"]);
});

test("sameOrigin compares origins, not paths", () => {
  assert.equal(sameOrigin("https://a.test/x", "https://a.test/y"), true);
  assert.equal(sameOrigin("https://a.test/x", "https://b.test/y"), false);
});

test("follow records a redirect chain", async () => {
  const result = await follow(`${server.url}/chain1`);
  assert.equal(result.status, 200);
  assert.equal(result.chain.length, 3);
  assert.equal(result.finalUrl, `${server.url}/chain3`);
  assert.equal(result.loop, false);
});

test("follow stops on a redirect loop", async () => {
  const result = await follow(`${server.url}/loop1`);
  assert.equal(result.loop, true);
  assert.ok(result.chain.length >= 2);
});

test("crawl finds broken links, chains and loops", async () => {
  const result = await crawl(`${server.url}/`);
  const brokenUrls = result.broken.map((entry) => entry.url);
  assert.ok(brokenUrls.includes(`${server.url}/broken`));
  const brokenEntry = result.broken.find((entry) => entry.url === `${server.url}/broken`);
  assert.equal(brokenEntry.status, 404);
  assert.ok(brokenEntry.referrers.includes(`${server.url}/`));

  const chainUrls = result.chains.map((entry) => entry.url);
  assert.ok(chainUrls.includes(`${server.url}/chain1`));
  const chainEntry = result.chains.find((entry) => entry.url === `${server.url}/chain1`);
  assert.equal(chainEntry.hops, 2);

  const loopUrls = result.loops.map((entry) => entry.url);
  assert.ok(loopUrls.includes(`${server.url}/loop1`));
});

test("crawl stays on the seed origin", async () => {
  const result = await crawl(`${server.url}/`);
  assert.ok(!result.results.some((entry) => entry.url.startsWith("http://example.invalid")));
});

test("crawl follows the origin the seed redirected to", async () => {
  const target = await startSimpleServer((request, response) => {
    if (request.url === "/page") {
      response.writeHead(200, { "content-type": "text/html" });
      return response.end('<a href="/other">other</a><a href="/missing">missing</a>');
    }
    if (request.url === "/other") {
      response.writeHead(200, { "content-type": "text/html" });
      return response.end("other");
    }
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("nope");
  });
  const start = await startSimpleServer((request, response) => {
    response.writeHead(301, { location: `${target.url}/page` });
    response.end();
  });

  const result = await crawl(`${start.url}/`);
  assert.equal(result.origin, target.url);
  assert.ok(result.results.some((entry) => entry.url === `${target.url}/other`));
  assert.ok(result.broken.some((entry) => entry.url === `${target.url}/missing`));

  await start.close();
  await target.close();
});

test("crawl respects max-urls", async () => {
  const result = await crawl(`${server.url}/`, { maxUrls: 3 });
  assert.ok(result.pagesCrawled <= 3);
});

test("links in comments, scripts and styles are ignored, and <base href> is honoured", () => {
  const html = '<base href="/docs/"><a href="guide">g</a><!-- <a href="/old">o</a> --><script>var s = \'<a href="/js">x</a>\'</script><style>/* <a href="/css"> */</style>';
  assert.deepEqual(extractLinks(html, "https://x.test/"), ["https://x.test/docs/guide"]);
});

test("a large non-HTML file is not downloaded", async () => {
  const http = await import("node:http");
  let sent = 0;
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/pdf" });
    const chunk = Buffer.alloc(64 * 1024, "a");
    const timer = setInterval(() => {
      if (res.destroyed || sent > 200) { clearInterval(timer); return res.end(); }
      sent += 1;
      res.write(chunk);
    }, 1);
    res.on("close", () => clearInterval(timer));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const result = await follow(`http://127.0.0.1:${server.address().port}/f.pdf`, { timeoutMs: 3000 });
  server.close();
  assert.equal(result.status, 200);
  assert.equal(result.body, "");
  assert.ok(sent < 200, "stopped reading early");
});
