import { homedir } from "node:os";
import { join } from "node:path";

export function resolveStandaloneAgentDir(
  env: Record<string, string | undefined> = process.env,
  homeDir: string = homedir(),
): string {
  return env.KB_CODING_AGENT_DIR || env.PI_CODING_AGENT_DIR || join(homeDir, ".pi", "agent");
}