import { describe, expect, it } from "vitest";
import { detectGitProviderFromRemoteUrl } from "./git-provider.js";

describe("detectGitProviderFromRemoteUrl", () => {
  it("detects GitHub remotes", () => {
    expect(detectGitProviderFromRemoteUrl("git@github.com:owner/repo.git")).toBe("github");
    expect(detectGitProviderFromRemoteUrl("https://github.com/owner/repo.git")).toBe("github");
  });

  it("detects GitLab remotes", () => {
    expect(detectGitProviderFromRemoteUrl("git@gitlab.com:group/repo.git")).toBe("gitlab");
    expect(detectGitProviderFromRemoteUrl("https://gitlab.example.com/group/repo.git")).toBe("gitlab");
  });

  it("detects Azure DevOps remotes", () => {
    expect(detectGitProviderFromRemoteUrl("https://dev.azure.com/org/project/_git/repo")).toBe("azure-devops");
    expect(detectGitProviderFromRemoteUrl("git@ssh.dev.azure.com:v3/org/project/repo")).toBe("azure-devops");
    expect(detectGitProviderFromRemoteUrl("https://org.visualstudio.com/project/_git/repo")).toBe("azure-devops");
  });

  it("returns null for unknown remotes", () => {
    expect(detectGitProviderFromRemoteUrl("https://example.com/team/repo.git")).toBeNull();
  });
});