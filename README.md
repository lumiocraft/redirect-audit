# redirect-audit

[![CI](https://github.com/lumiocraft/redirect-audit/actions/workflows/ci.yml/badge.svg)](https://github.com/lumiocraft/redirect-audit/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE) ![node](https://img.shields.io/badge/node-%3E%3D18-339933) ![dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)

Crawl a site and report broken links, redirect chains and redirect loops.

Link checkers tell you whether a page answers. They rarely tell you that the link goes through three redirects, or that two pages redirect to each other, which is what quietly burns crawl budget and slows every visitor down.

**1. Input.** A site with an old pricing page that redirects twice, a dead blog link and two pages that redirect to each other.

![Input: what the site returns](docs/1-input.png)

**2. Run.** One command crawls it and groups the findings.

![Run: redirect-audit report](docs/2-run.png)

**3. Result.** `--fail-on broken` exits 1 for CI, and `--verbose` lists every crawled URL.

![Result: exit code and URL list](docs/3-result.png)

```console
$ redirect-audit http://127.0.0.1:34799/
redirect-audit 0.1.1
seed     http://127.0.0.1:34799/
crawled  7 pages · 7 links

broken (1)
  404  /broken  linked from /

redirect loops (1)
  /loop1 -> /loop2  linked from /

redirect chains (1)
  /chain1 -> /chain2 -> /chain3
  2 redirects  linked from /

Found 1 broken, 1 loop, 1 chain.
```

That is the real output of a run against the small test site in `test/server.js` (the picture above is that same text, copied from the terminal and drawn onto a plain dark background, not a terminal screenshot), which has one broken link, one redirect loop and one redirect chain.

Real run against a production site, 120 pages and 1518 links in 5.5 seconds:

```console
$ redirect-audit https://nodejs.org/ --max-urls 120 --max-depth 2
redirect-audit 0.1.1
seed     https://nodejs.org/
crawled  120 pages · 1518 links

redirect chains (1)
  /en/learn -> /learn/ -> /learn
  2 redirects  linked from /, /en

Found 1 chain.
```

Every internal link on those pages resolved; the one finding is a two hop redirect that costs a visitor an extra round trip on the way to the docs.

## Start here

1. Install it:

   ```sh
   npm install --global github:lumiocraft/redirect-audit
   ```

2. Crawl a site:

   ```sh
   redirect-audit https://example.com/
   ```

3. It reports broken links, redirect chains and loops. `--check` makes chains and loops fail a build; [Usage](#usage) has the flags.

## Install

```console
$ npm install --global github:lumiocraft/redirect-audit
```

or without installing:

```console
$ npx github:lumiocraft/redirect-audit https://example.com/
```

Node 18 or newer. No dependencies, it uses the built-in `fetch`.

## Usage

```console
redirect-audit <url> [--json] [--max-urls 50] [--max-depth 3] [--max-hops 10]
                      [--concurrency 4] [--timeout 15000] [--all-origins]
                      [--fail-on broken|chains|any] [--verbose]
```

| Flag | What it does |
| --- | --- |
| `--json` | Print every crawled URL, its status, final URL, hop count and referrers. |
| `--max-urls` | Stop after this many pages (default 50). |
| `--max-depth` | How many clicks from the seed to follow (default 3). |
| `--max-hops` | Give up on one URL after this many redirects (default 10). |
| `--concurrency` | Parallel requests (default 4). |
| `--timeout` | Per-request timeout in milliseconds (default 15000). |
| `--all-origins` | Follow links to other domains too. Off by default. |
| `--fail-on` | `broken`, `chains` or `any`: exit 1 when that is found. |
| `--verbose` | List every crawled URL with its status and hop count. |

Exit codes: `0` no findings, `1` findings that match `--fail-on`, `2` bad arguments or the seed could not be fetched.

### Before and after a migration

Point it at the old URL map first, then at the new one. Chains that appear after a migration are almost always a redirect rule that was added on top of an existing one instead of replacing it.

```console
$ redirect-audit https://example.com/ --max-urls 200 --fail-on any
```

### CI

```yaml
- name: Audit redirects
  run: npx github:lumiocraft/redirect-audit https://staging.example.com/ --fail-on broken
```

`--fail-on broken` is a safe gate: it only fails on 4xx, 5xx, network errors and loops. Use `chains` when you want one-hop redirects to be an error too.

## How it works

1. Fetch the seed with redirects turned off, so every hop can be recorded instead of being followed silently.
2. Follow `Location` headers one at a time, up to `--max-hops`, and stop if a URL repeats. A repeat is reported as a loop. If the seed itself redirects, the rest of the crawl follows the origin it landed on, so an `http` to `https` or `www` to apex redirect does not stop the crawl at one page.
3. Parse `<a href>` from HTML responses (other content types such as PDFs are checked by status only and never downloaded), resolve relative URLs against the page that linked them, and queue same-origin links until `--max-urls` or `--max-depth` is reached.
4. Report what matters: pages that answer with 4xx or 5xx, chains of two or more redirects, and loops. Every finding keeps the pages that link to it.

## Limits

- Links are read from the HTML the server returns. Anything a browser would only see after JavaScript runs is invisible here.
- The HTML parser is a regular expression over `<a href>`, not a full parser. It skips comments, `<script>` and `<style>` blocks, honours `<base href>`, and handles quoted, single-quoted and unquoted attributes; it does not follow `<link rel>` or assets.
- `robots.txt` is not read. Run it against your own site, or a site you have permission to crawl.
- Only `http` and `https` links are followed. `mailto:`, `tel:`, `javascript:` and bare `#anchors` are ignored.
- One request per URL, no caching layer. A slow site will make the crawl slow, so lower `--concurrency` if a site complains.

## Tests

```console
$ npm test
```

15 tests on the Node built-in test runner against a local HTTP server: link extraction, relative URLs, redirect chains, loops, 404s, referrers, origin filtering and the CLI exit codes.

## License

MIT. See [LICENSE](LICENSE).

---

Made by Lumiocraft - https://github.com/lumiocraft
