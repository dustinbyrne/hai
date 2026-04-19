import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { getBuildPaths } from "../build-paths";

describe("getBuildPaths", () => {
  it("decodes file URLs with spaces into filesystem paths", () => {
    const cliRoot = join(process.cwd(), "workspace with spaces", "packages", "cli");
    const moduleUrl = pathToFileURL(join(cliRoot, "build.ts")).href;

    const paths = getBuildPaths(moduleUrl);

    expect(paths.cliRoot).toBe(cliRoot);
    expect(paths.workspaceRoot).toBe(join(process.cwd(), "workspace with spaces"));
    expect(paths.outDir).toBe(join(cliRoot, "dist"));
    expect(paths.dashboardClientSrc).toBe(
      join(process.cwd(), "workspace with spaces", "packages", "dashboard", "dist", "client"),
    );
    expect(paths.cliRoot).not.toContain("%20");
  });
});