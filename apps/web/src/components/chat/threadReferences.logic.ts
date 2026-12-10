// Fork-only. Collects a thread's references: the pull requests and issues T3 links to it, and the
// links its messages mention, sorted by kind and deduplicated.

export type ThreadReferenceKind = "ticket" | "pullRequest" | "doc" | "design" | "link";

export interface ThreadReference {
  readonly kind: ThreadReferenceKind;
  readonly url: string;
  /** Short name: a ticket key, a pull request number and repository, a page title, or a host. */
  readonly label: string;
  /** Extra context such as a linked issue's title, or null. */
  readonly detail: string | null;
}

const URL_IN_TEXT = /\bhttps?:\/\/[^\s<>()[\]{}"'`|\\^]+/g;
const TRAILING = /[.,;:!?*_~]+$/;
const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\])(:\d+)?$/i;
const KIND_ORDER: Record<ThreadReferenceKind, number> = {
  ticket: 0,
  pullRequest: 1,
  doc: 2,
  design: 3,
  link: 4,
};

/** The http(s) links in `text`, without trailing punctuation, in order. */
export function extractUrls(text: string): string[] {
  if (!text.includes("http")) return [];
  return [...text.matchAll(URL_IN_TEXT)].map((match) => match[0].replace(TRAILING, ""));
}

const decodeSlug = (slug: string) => {
  try {
    return decodeURIComponent(slug.replace(/\+/g, " ")).replace(/-/g, " ").trim();
  } catch {
    return slug;
  }
};

/** What a link points at, or null for local addresses and malformed links. */
export function classifyUrl(raw: string): ThreadReference | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (LOCAL_HOST.test(url.host)) return null;
  const host = url.hostname.replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  const segments = path.split("/").filter(Boolean);

  if (host.endsWith("atlassian.net") || host.includes("jira")) {
    const key =
      /\/browse\/([A-Z][A-Z0-9]+-\d+)/.exec(path)?.[1] ??
      /(?:^|[?&])selectedIssue=([A-Z][A-Z0-9]+-\d+)/.exec(url.search)?.[1];
    if (key)
      return { kind: "ticket", url: `${url.origin}/browse/${key}`, label: key, detail: null };
    const page = /\/pages\/\d+(?:\/([^/]+))?/.exec(path);
    if (page) {
      return {
        kind: "doc",
        url: raw,
        label: page[1] ? decodeSlug(page[1]) : host,
        detail: null,
      };
    }
  }
  const pull =
    host === "github.com"
      ? /^\/([^/]+)\/([^/]+)\/pull\/(\d+)/.exec(path)
      : host === "bitbucket.org"
        ? /^\/([^/]+)\/([^/]+)\/pull-requests\/(\d+)/.exec(path)
        : /^\/(.+)\/([^/]+)\/-\/merge_requests\/(\d+)/.exec(path);
  if (pull) {
    const base = url.origin + pull[0];
    return { kind: "pullRequest", url: base, label: `#${pull[3]} ${pull[2]}`, detail: null };
  }
  if (host.endsWith("figma.com")) {
    const name = /^\/(?:design|file|board|proto|make|slides)\/[^/]+\/([^/]+)/.exec(path)?.[1];
    return { kind: "design", url: raw, label: name ? decodeSlug(name) : host, detail: null };
  }
  const last = segments.at(-1);
  return {
    kind: "link",
    url: raw,
    label: last ? `${host} / ${decodeSlug(last).slice(0, 48)}` : host,
    detail: null,
  };
}

interface LinkedPullRequest {
  readonly url: string;
  readonly number: number;
  readonly repository: string;
}
interface LinkedIssue {
  readonly url: string;
  readonly displayKey: string;
  readonly title: string;
}

/** Linked pull requests and issues first, then mentioned links, by kind, each url once. */
export function mergeReferences(
  pullRequests: ReadonlyArray<LinkedPullRequest>,
  issues: ReadonlyArray<LinkedIssue>,
  mentioned: ReadonlyArray<string>,
): ThreadReference[] {
  const byUrl = new Map<string, ThreadReference>();
  const add = (reference: ThreadReference | null) => {
    if (!reference) return;
    const key = reference.url.replace(/\/+$/, "").toLowerCase();
    if (!byUrl.has(key)) byUrl.set(key, reference);
  };
  for (const issue of issues) {
    const known = classifyUrl(issue.url);
    add({
      kind: "ticket",
      url: known?.kind === "ticket" ? known.url : issue.url,
      label: issue.displayKey,
      detail: issue.title,
    });
  }
  for (const pull of pullRequests) {
    const known = classifyUrl(pull.url);
    const repository = pull.repository.split("/").at(-1) ?? pull.repository;
    add({
      kind: "pullRequest",
      url: known?.kind === "pullRequest" ? known.url : pull.url,
      label: `#${pull.number} ${repository}`,
      detail: null,
    });
  }
  for (const url of mentioned) add(classifyUrl(url));
  return [...byUrl.values()].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}
