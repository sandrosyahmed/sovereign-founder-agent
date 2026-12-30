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

export async function publishFilesToGitHub(
  { repoName, description = "Built with Sovereign Founder Agent", files = [], isPrivate = false },
  { token = process.env.GITHUB_TOKEN || "" } = {},
) {
  if (!token) {
    throw new Error("GITHUB_TOKEN is required to publish repositories to GitHub. Add GITHUB_TOKEN in Vercel Environment Variables.");
  }
  const cleanName = String(repoName || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!cleanName) throw new Error("Provide a valid repository name.");

  const userRes = await fetch(`${GH_API}/user`, { headers: ghHeaders(token) });
  if (!userRes.ok) throw new Error(`GitHub auth failed (HTTP ${userRes.status})`);
  const user = await userRes.json();
  const owner = user.login;

  const createRes = await fetch(`${GH_API}/user/repos`, {
    method: "POST",
    headers: ghHeaders(token),
    body: JSON.stringify({ name: cleanName, description, private: isPrivate, auto_init: false }),
  });
  if (!createRes.ok && createRes.status !== 422) {
    const err = await createRes.text();
    throw new Error(`Failed to create repo (${createRes.status}): ${err.slice(0, 160)}`);
  }

  const pushed = [];
  for (const f of files) {
    const contentB64 = Buffer.from(f.content || "", "utf8").toString("base64");
    const putRes = await fetch(
      `${GH_API}/repos/${owner}/${cleanName}/contents/${encodeURIComponent(f.path)}`,
      {
        method: "PUT",
        headers: ghHeaders(token),
        body: JSON.stringify({
          message: `feat: publish ${f.path} via Sovereign Founder Agent`,
          content: contentB64,
        }),
      },
    );
    if (putRes.ok) pushed.push(f.path);
  }

  return {
    repoUrl: `https://github.com/${owner}/${cleanName}`,
    owner,
    repoName: cleanName,
    filesPushed: pushed,
  };
}
