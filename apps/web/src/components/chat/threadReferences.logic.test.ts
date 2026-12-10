import { describe, expect, it } from "vite-plus/test";

import { classifyUrl, extractUrls, mergeReferences } from "./threadReferences.logic";

describe("extractUrls", () => {
  it("finds links without trailing punctuation or markdown wrappers", () => {
    expect(
      extractUrls(
        "See [PR #362](https://bitbucket.org/acme/app/pull-requests/362). Also https://x.dev/a, and **https://y.dev/b**",
      ),
    ).toEqual([
      "https://bitbucket.org/acme/app/pull-requests/362",
      "https://x.dev/a",
      "https://y.dev/b",
    ]);
    expect(extractUrls("no links here")).toEqual([]);
  });
});

describe("classifyUrl", () => {
  it("reads Jira tickets from browse and board links", () => {
    expect(classifyUrl("https://acme.atlassian.net/browse/SPEC-372")).toMatchObject({
      kind: "ticket",
      label: "SPEC-372",
    });
    expect(
      classifyUrl(
        "https://acme.atlassian.net/jira/software/projects/SPEC/boards/1?selectedIssue=SPEC-9",
      ),
    ).toMatchObject({
      kind: "ticket",
      label: "SPEC-9",
      url: "https://acme.atlassian.net/browse/SPEC-9",
    });
  });

  it("reads pull requests on GitHub, Bitbucket and GitLab", () => {
    expect(classifyUrl("https://github.com/o/repo/pull/12/files")).toMatchObject({
      kind: "pullRequest",
      label: "#12 repo",
      url: "https://github.com/o/repo/pull/12",
    });
    expect(classifyUrl("https://bitbucket.org/o/app/pull-requests/362/diff")).toMatchObject({
      label: "#362 app",
    });
    expect(classifyUrl("https://gitlab.com/g/sub/proj/-/merge_requests/4")).toMatchObject({
      kind: "pullRequest",
      label: "#4 proj",
    });
  });

  it("names Confluence pages and Figma files from their slugs", () => {
    expect(
      classifyUrl("https://acme.atlassian.net/wiki/spaces/HID/pages/123/OCR+Redesign+Notes"),
    ).toMatchObject({ kind: "doc", label: "OCR Redesign Notes" });
    expect(
      classifyUrl("https://www.figma.com/design/abc/Add-Records-V2?node-id=1-2"),
    ).toMatchObject({
      kind: "design",
      label: "Add Records V2",
    });
  });

  it("drops local addresses and malformed links", () => {
    expect(classifyUrl("http://127.0.0.1:5733/")).toBeNull();
    expect(classifyUrl("http://localhost:3000/x")).toBeNull();
    expect(classifyUrl("https://")).toBeNull();
  });
});

describe("mergeReferences", () => {
  it("puts linked items first, dedupes, and sorts by kind", () => {
    const references = mergeReferences(
      [{ url: "https://bitbucket.org/o/app/pull-requests/362", number: 362, repository: "o/app" }],
      [
        {
          url: "https://acme.atlassian.net/browse/SPEC-372",
          displayKey: "SPEC-372",
          title: "Add Records V2",
        },
      ],
      [
        "https://example.com/guide",
        "https://bitbucket.org/o/app/pull-requests/362/diff",
        "https://acme.atlassian.net/browse/SPEC-372",
        "https://acme.atlassian.net/browse/SPEC-340",
      ],
    );
    expect(
      references.map((reference) => [reference.kind, reference.label, reference.detail]),
    ).toEqual([
      ["ticket", "SPEC-372", "Add Records V2"],
      ["ticket", "SPEC-340", null],
      ["pullRequest", "#362 app", null],
      ["link", "example.com / guide", null],
    ]);
  });
});
