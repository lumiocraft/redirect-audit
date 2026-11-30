export function shortUrl(url, origin) {
  try {
    const parsed = new URL(url);
    if (parsed.origin === origin) {
      const path = parsed.pathname + parsed.search;
      return path === "" ? "/" : path;
    }
    return url;
  } catch {
    return url;
  }
}

function referrerText(referrers, origin, limit = 3) {
  if (!referrers.length) return "";
  const shown = referrers.slice(0, limit).map((url) => shortUrl(url, origin));
  const extra = referrers.length - shown.length;
  return `  linked from ${shown.join(", ")}${extra > 0 ? ` and ${extra} more` : ""}`;
}

export function renderReport(result) {
  const lines = [];
  lines.push("redirect-audit 0.1.0");
  lines.push(`seed     ${result.seed}`);
  lines.push(`crawled  ${result.pagesCrawled} pages · ${result.linksFound} links`);
  lines.push("");

  if (result.broken.length) {
    lines.push(`broken (${result.broken.length})`);
    for (const entry of result.broken) {
      const status = entry.status ? String(entry.status) : "ERR";
      lines.push(`  ${status.padEnd(4)} ${shortUrl(entry.url, result.origin)}${referrerText(entry.referrers, result.origin)}`);
      if (entry.error) lines.push(`       ${entry.error}`);
    }
    lines.push("");
  }

  if (result.loops.length) {
    lines.push(`redirect loops (${result.loops.length})`);
    for (const entry of result.loops) {
      const path = entry.chain.map((hop) => shortUrl(hop.url, result.origin)).join(" -> ");
      lines.push(`  ${path}${referrerText(entry.referrers, result.origin)}`);
    }
    lines.push("");
  }

  if (result.chains.length) {
    lines.push(`redirect chains (${result.chains.length})`);
    for (const entry of result.chains) {
      const path = entry.chain.map((hop) => shortUrl(hop.url, result.origin)).join(" -> ");
      lines.push(`  ${path}`);
      lines.push(`  ${entry.hops} redirects${referrerText(entry.referrers, result.origin)}`);
    }
    lines.push("");
  }

  if (!result.broken.length && !result.loops.length && !result.chains.length) {
    lines.push("No broken links, redirect loops or redirect chains found.");
  } else {
    const parts = [];
    if (result.broken.length) parts.push(`${result.broken.length} broken`);
    if (result.loops.length) parts.push(`${result.loops.length} loop${result.loops.length === 1 ? "" : "s"}`);
    if (result.chains.length) parts.push(`${result.chains.length} chain${result.chains.length === 1 ? "" : "s"}`);
    lines.push(`Found ${parts.join(", ")}.`);
  }
  return lines.join("\n");
}
