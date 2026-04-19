import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function getBuildPaths(moduleUrl: string) {
  const cliRoot = dirname(fileURLToPath(moduleUrl));
  const workspaceRoot = join(cliRoot, "..", "..");
  const outDir = join(cliRoot, "dist");

  return {
    cliRoot,
    workspaceRoot,
    outDir,
    dashboardClientSrc: join(workspaceRoot, "packages", "dashboard", "dist", "client"),
  };
}