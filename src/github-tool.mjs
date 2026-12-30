const GH_API = "https://api.github.com";

function ghHeaders(token = process.env.GITHUB_TOKEN || "") {
  const h = {
    Accept: "application/vnd.github+json",
    "User-Agent": "sovereign-founder-agent/2.0",
    "Content-Type": "application/json",
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export async function listUserRepos(username, { offline = false, limit = 10 } = {}) {
  if (offline) {
    return [
      {
        fullName: `${username || "sandrosyahmed"}/offline-demo-repo`,
        stars: 12,
        language: "JavaScript",
        updatedAt: new Date().toISOString(),
      },
    ];
  }
  const clean = String(username || "").trim().replace(/^@/, "");
  if (!clean) throw new Error("Provide a GitHub username.");

  const res = await fetch(
    `${GH_API}/users/${encodeURIComponent(clean)}/repos?sort=updated&per_page=${limit}`,
    { headers: ghHeaders(), signal: AbortSignal.timeout(6000) },
  );
  if (!res.ok) throw new Error(`GitHub API error (HTTP ${res.status})`);
  const repos = await res.json();
  return repos.map((r) => ({
    fullName: r.full_name,
    stars: r.stargazers_count,
    language: r.language,
    private: r.private,
    url: r.html_url,
    updatedAt: r.updated_at,
  }));
}

export async function createGitHubIssue(
  { repo, title, body = "" },
  { offline = false, token = process.env.GITHUB_TOKEN || "" } = {},
) {
  if (offline) {
    return {
      url: `https://github.com/${repo}/issues/999`,
      number: 999,
      title,
      offline: true,
    };
  }
  if (!token) {
    throw new Error("GITHUB_TOKEN environment variable is required to create GitHub issues.");
  }
  const res = await fetch(`${GH_API}/repos/${repo}/issues`, {
    method: "POST",
    headers: ghHeaders(token),
    body: JSON.stringify({ title, body }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create issue (${res.status}): ${errText.slice(0, 160)}`);
  }
  const issue = await res.json();
  return { url: issue.html_url, number: issue.number, title: issue.title };
}
