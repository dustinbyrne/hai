import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { resolveStandaloneAgentDir } from "../standalone-bootstrap";

describe("resolveStandaloneAgentDir", () => {
  it("defaults standalone kb binaries to the pi agent directory", () => {
    expect(resolveStandaloneAgentDir({}, join("C:", "Users", "Gerrit"))).toBe(
      join("C:", "Users", "Gerrit", ".pi", "agent"),
    );
  });

  it("inherits PI_CODING_AGENT_DIR when present", () => {
    expect(
      resolveStandaloneAgentDir({
        PI_CODING_AGENT_DIR: join("D:", "custom", "pi-agent"),
      }, join("C:", "Users", "Gerrit")),
    ).toBe(join("D:", "custom", "pi-agent"));
  });

  it("preserves an explicit KB_CODING_AGENT_DIR override", () => {
    expect(
      resolveStandaloneAgentDir({
        PI_CODING_AGENT_DIR: join("D:", "custom", "pi-agent"),
        KB_CODING_AGENT_DIR: join("E:", "custom", "kb-agent"),
      }, join("C:", "Users", "Gerrit")),
    ).toBe(join("E:", "custom", "kb-agent"));
  });
});