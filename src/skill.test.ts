import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as pluginExports from "./index.js";

const SKILL_PATH = resolve(
  process.cwd(),
  ".agents/skills/glossary-setup/SKILL.md"
);

describe("glossary-setup AI skill", () => {
  const skill = readFileSync(SKILL_PATH, "utf8");

  it("has valid YAML frontmatter with name and description", () => {
    expect(skill).toMatch(/^---\n[\s\S]*?\n---\n/);
    expect(skill).toMatch(/^name:\s*glossary-setup$/m);
    expect(skill).toMatch(/^description:\s*.{20,}$/m);
  });

  it("covers detection, content scanning, source classification, wiring, and verification", () => {
    expect(skill).toContain("## 1. Detect Stack");
    expect(skill).toContain("## 2. Scan Content");
    expect(skill).toContain("## 3. Recommend `sources` Split");
    expect(skill).toContain("## 4. Install & Wire Up");
    expect(skill).toContain("## 5. Verify");
  });

  it("references real exported APIs and package stylesheet path", () => {
    expect(pluginExports).toHaveProperty("fileSource");
    expect(pluginExports).toHaveProperty("wikipediaSource");
    expect(skill).toContain("fileSource(");
    expect(skill).toContain("wikipediaSource(");
    expect(skill).toContain("rehype-glossary-popover/styles.css");
  });
});
