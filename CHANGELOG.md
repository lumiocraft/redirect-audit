# Changelog

## 0.1.0 - 2026-11-30

First release.

- Crawl a site from a seed URL, following same-origin links up to a page and depth limit.
- Report broken links with the pages that link to them.
- Report redirect chains of two or more hops, with the full chain.
- Report redirect loops.
- `--json`, `--verbose`, `--all-origins`, `--fail-on broken|chains|any`.
