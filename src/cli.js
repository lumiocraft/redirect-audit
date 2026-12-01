import { crawl } from "./crawl.js";
import { renderReport } from "./report.js";

const VERSION = "0.1.1";

const HELP = `redirect-audit ${VERSION}

Crawl a site and report broken links, redirect chains and redirect loops.

Usage
  redirect-audit <url> [options]

Options
  --json                 print the result as JSON
  --max-urls <n>         stop after crawling n pages (default 50)
  --max-depth <n>        how many clicks away from the seed to follow (default 3)
  --max-hops <n>         give up on a single URL after n redirects (default 10)
  --concurrency <n>      parallel requests (default 4)
  --timeout <ms>         per request timeout (default 15000)
  --all-origins          follow links to other domains too
  --fail-on <level>      broken, chains or any: exit 1 when that is found
  --verbose              list every crawled URL with its status and hop count
  --version              print the version
  --help                 print this text

Exit codes
  0 no findings, 1 findings that match --fail-on, 2 usage error or the seed could not be fetched
`;

function parseArgs(argv) {
  const options = { url: "", json: false, verbose: false, sameOrigin: true, failOn: "" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => {
      index += 1;
      return argv[index];
    };
    if (arg === "--json") options.json = true;
    else if (arg === "--verbose") options.verbose = true;
    else if (arg === "--all-origins") options.sameOrigin = false;
    else if (arg === "--max-urls") options.maxUrls = Number(next());
    else if (arg === "--max-depth") options.maxDepth = Number(next());
    else if (arg === "--max-hops") options.maxHops = Number(next());
    else if (arg === "--concurrency") options.concurrency = Number(next());
    else if (arg === "--timeout") options.timeoutMs = Number(next());
    else if (arg === "--fail-on") options.failOn = next();
    else if (arg === "--version") options.version = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg.startsWith("-")) throw new Error(`unknown option ${arg}`);
    else if (!options.url) options.url = arg;
    else throw new Error(`unexpected argument ${arg}`);
  }
  return options;
}

function shouldFail(result, failOn) {
  if (!failOn) return false;
  if (failOn === "broken") return result.broken.length > 0;
  if (failOn === "chains") return result.chains.length > 0 || result.loops.length > 0;
  if (failOn === "any") return result.broken.length > 0 || result.chains.length > 0 || result.loops.length > 0;
  return false;
}

export async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (!options.url) {
    process.stderr.write("redirect-audit: give a URL to crawl\n");
    return 2;
  }
  if (options.failOn && !["broken", "chains", "any"].includes(options.failOn)) {
    process.stderr.write("redirect-audit: --fail-on takes broken, chains or any\n");
    return 2;
  }

  let seed;
  try {
    seed = new URL(options.url).toString();
  } catch {
    process.stderr.write(`redirect-audit: ${options.url} is not a URL\n`);
    return 2;
  }

  const result = await crawl(seed, options);

  if (options.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    process.stdout.write(`${renderReport(result)}\n`);
    if (options.verbose) {
      process.stdout.write("\nall crawled URLs\n");
      for (const entry of result.results) {
        const status = entry.status ? String(entry.status) : "ERR";
        process.stdout.write(`  ${status.padEnd(4)} ${entry.url}${entry.hops ? ` (${entry.hops} redirect${entry.hops === 1 ? "" : "s"})` : ""}\n`);
      }
    }
  }

  if (result.seedError) return 2;
  return shouldFail(result, options.failOn) ? 1 : 0;
}
