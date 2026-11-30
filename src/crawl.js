const LINK_PATTERN = /<a\s[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

export function extractLinks(html, baseUrl) {
  const links = new Set();
  let match;
  LINK_PATTERN.lastIndex = 0;
  while ((match = LINK_PATTERN.exec(html)) !== null) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (!raw) continue;
    if (/^(mailto:|tel:|javascript:|data:|#)/i.test(raw)) continue;
    try {
      const url = new URL(raw, baseUrl);
      url.hash = "";
      links.add(url.toString());
    } catch {
      // an unparsable href is not worth failing the crawl over
    }
  }
  return [...links];
}

export function sameOrigin(a, b) {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

async function fetchOnce(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: controller.signal,
      headers: { "user-agent": "redirect-audit/0.1 (+https://github.com/botyoiu852/lumio-redirect-audit)" },
    });
    return {
      status: response.status,
      location: response.headers.get("location"),
      contentType: response.headers.get("content-type") || "",
      body: response.status >= 200 && response.status < 300 ? await response.text() : "",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function follow(url, options = {}) {
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxHops = options.maxHops ?? 10;
  const chain = [];
  let current = url;
  const seen = new Set();

  for (let hop = 0; hop <= maxHops; hop += 1) {
    if (seen.has(current)) {
      return { url, chain, finalUrl: current, status: 0, loop: true, error: "", body: "", contentType: "" };
    }
    seen.add(current);

    let response;
    try {
      response = await fetchOnce(current, timeoutMs);
    } catch (error) {
      return {
        url,
        chain,
        finalUrl: current,
        status: 0,
        loop: false,
        error: error.name === "AbortError" ? "timed out" : error.message,
        body: "",
        contentType: "",
      };
    }

    const isRedirect = response.status >= 300 && response.status < 400 && response.location;
    chain.push({ url: current, status: response.status, location: response.location || "" });

    if (!isRedirect) {
      return {
        url,
        chain,
        finalUrl: current,
        status: response.status,
        loop: false,
        error: "",
        body: response.body,
        contentType: response.contentType,
      };
    }

    try {
      current = new URL(response.location, current).toString();
    } catch {
      return {
        url,
        chain,
        finalUrl: current,
        status: response.status,
        loop: false,
        error: `unusable Location header: ${response.location}`,
        body: "",
        contentType: "",
      };
    }
  }

  return { url, chain, finalUrl: current, status: 0, loop: false, error: `more than ${maxHops} redirects`, body: "", contentType: "" };
}

export async function crawl(seed, options = {}) {
  const maxUrls = options.maxUrls ?? 50;
  const maxDepth = options.maxDepth ?? 3;
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxHops = options.maxHops ?? 10;
  const concurrency = Math.max(1, options.concurrency ?? 4);
  const stayOnOrigin = options.sameOrigin !== false;

  const visited = new Map(); // url -> result
  const links = []; // { from, to }
  const queue = [{ url: seed, depth: 0, from: "" }];
  const queued = new Set([seed]);

  const worker = async () => {
    while (queue.length) {
      const item = queue.shift();
      const result = await follow(item.url, { timeoutMs, maxHops });
      visited.set(item.url, { ...result, depth: item.depth });

      const isHtml = result.contentType.includes("text/html");
      if (result.status >= 200 && result.status < 300 && isHtml && item.depth < maxDepth) {
        for (const target of extractLinks(result.body, result.finalUrl)) {
          links.push({ from: item.url, to: target });
          if (stayOnOrigin && !sameOrigin(seed, target)) continue;
          if (queued.has(target)) continue;
          if (queued.size >= maxUrls) continue;
          queued.add(target);
          queue.push({ url: target, depth: item.depth + 1, from: item.url });
        }
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, worker));

  const referrersByUrl = new Map();
  for (const link of links) {
    if (!referrersByUrl.has(link.to)) referrersByUrl.set(link.to, new Set());
    referrersByUrl.get(link.to).add(link.from);
  }

  const broken = [];
  const chains = [];
  const loops = [];

  for (const [url, result] of visited) {
    const referrers = [...(referrersByUrl.get(url) || [])];
    if (result.loop) {
      loops.push({ url, chain: result.chain, referrers });
      continue;
    }
    if (result.error) {
      broken.push({ url, status: 0, error: result.error, referrers });
      continue;
    }
    if (result.status >= 400) {
      broken.push({ url, status: result.status, error: "", referrers });
    }
    const redirects = result.chain.filter((hop) => hop.status >= 300 && hop.status < 400);
    if (redirects.length >= 2) {
      chains.push({ url, chain: result.chain, hops: redirects.length, referrers });
    }
  }

  const seedResult = visited.get(seed) || {};
  return {
    seed,
    seedError: seedResult.error || "",
    pagesCrawled: visited.size,
    linksFound: links.length,
    broken,
    chains,
    loops,
    results: [...visited.entries()].map(([url, result]) => ({
      url,
      status: result.status,
      finalUrl: result.finalUrl,
      hops: result.chain.length - 1,
      error: result.error,
      referrers: [...(referrersByUrl.get(url) || [])],
    })),
  };
}
