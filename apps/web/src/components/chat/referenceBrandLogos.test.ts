import { describe, expect, it } from "vite-plus/test";

import { referenceBrand } from "./referenceBrandLogos";

describe("referenceBrand", () => {
  it.each([
    ["https://symph.atlassian.net/browse/SPEC-372", "jira"],
    ["https://symph.atlassian.net/wiki/spaces/HID/pages/123/Plan", "confluence"],
    ["https://bitbucket.org/symph/mwell/pull-requests/12", "bitbucket"],
    ["https://github.com/pingdotgg/t3code/pull/1", "github"],
    ["https://gitlab.example.com/a/b/-/merge_requests/3", "gitlab"],
    ["https://www.figma.com/design/abc/Home", "figma"],
    ["https://docs.google.com/document/d/1/edit", "googleDocs"],
    ["https://docs.google.com/spreadsheets/d/1/edit", "googleSheets"],
    ["https://drive.google.com/file/d/1/view", "googleDrive"],
    ["https://linear.app/team/issue/ENG-1", "linear"],
    ["https://www.loom.com/share/abc", "loom"],
  ])("%s → %s", (url, brand) => {
    expect(referenceBrand(url)).toBe(brand);
  });

  it("returns null for other sites and bad links", () => {
    expect(referenceBrand("https://id.stg.mwell.com.ph/login")).toBeNull();
    expect(referenceBrand("https://notgithub.com/x")).toBeNull();
    expect(referenceBrand("not a url")).toBeNull();
  });
});
