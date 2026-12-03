# Changelog

## 0.1.1 - 2026-12-03

- Fix: links inside HTML comments, scripts and styles were reported as broken pages.
- Fix: `<base href>` is honoured when resolving relative links.
- Fix: non-HTML responses (PDFs, archives) are no longer downloaded in full.
- Fix: verbose output showed `-1 redirects` for failed requests.

## 0.1.1 - 2026-12-01

Version string and docs only. The crawler is unchanged.

- README picture redrawn on a warm charcoal background with an amber prompt. It is the real output of the test-site run, drawn as an image. The title bar in the picture is a drawn frame, not a real window.
- README sample output uses the same port as the picture.

## 0.1.0 - 2026-11-30

First release.

- Crawl a site from a seed URL, following same-origin links up to a page and depth limit.
- Report broken links with the pages that link to them.
- Report redirect chains of two or more hops, with the full chain.
- Report redirect loops.
- `--json`, `--verbose`, `--all-origins`, `--fail-on broken|chains|any`.
