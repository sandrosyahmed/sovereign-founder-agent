const PRIVATE_HOST_REGEX =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[?::1\]?|172\.(1[6-9]|2\d|3[01])\.)/i;

export function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Blocked non-HTTP protocol: ${parsed.protocol}`);
  }
  if (PRIVATE_HOST_REGEX.test(parsed.hostname)) {
    throw new Error(`SSRF protection blocked private host: ${parsed.hostname}`);
  }
  return parsed.toString();
}

export function htmlToReadableText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|tr|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function fetchReadablePage(rawUrl, { offline = false, maxChars = 6000 } = {}) {
  const safeUrl = assertSafePublicUrl(rawUrl);
  if (offline) {
    return {
      url: safeUrl,
      title: "Offline Page Preview",
      text: `Offline mode active — would fetch and parse ${safeUrl}.`,
    };
  }

  const res = await fetch(safeUrl, {
    headers: { "User-Agent": "sovereign-founder-agent/2.0" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${safeUrl} (HTTP ${res.status})`);
  }
  const html = await res.text();
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? htmlToReadableText(titleMatch[1]).slice(0, 140) : safeUrl;
  const text = htmlToReadableText(html).slice(0, maxChars);
  return { url: safeUrl, title, text };
}

export async function searchGitHubRepos(query, { offline = false, limit = 5 } = {}) {
  if (offline) {
    return [
      {
        fullName: "example/offline-competitor",
        stars: 1200,
        language: "TypeScript",
        description: `Offline GitHub market scan result for "${query}".`,
        url: "https://github.com/example/offline-competitor",
      },
    ];
  }

  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=${limit}`;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "sovereign-founder-agent/2.0",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`GitHub search error (HTTP ${res.status})`);
  const data = await res.json();
  return (data.items || []).map((r) => ({
    fullName: r.full_name,
    stars: r.stargazers_count,
    language: r.language,
    description: r.description,
    url: r.html_url,
  }));
}
