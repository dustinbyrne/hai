import { execFileSync } from "node:child_process";
import type { GitProvider } from "@kb/core";

export type HostedGitProvider = Exclude<GitProvider, "auto">;

export interface PullRequestRequest {
  rootDir: string;
  remote: string;
  sourceBranch: string;
  targetBranch: string;
  title: string;
  body: string;
}

export interface PullRequestInfo {
  provider: HostedGitProvider;
  url: string;
}

function runCommand(rootDir: string, command: string, args: string[]): string {
  try {
    return execFileSync(command, args, {
      cwd: rootDir,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error: any) {
    const stderr = String(error?.stderr || "").trim();
    const message = stderr || error?.message || `Failed to run ${command}`;
    throw new Error(message);
  }
}

function normalizeBranchRef(branch: string): string {
  return branch.startsWith("refs/") ? branch : `refs/heads/${branch}`;
}

function extractFirstUrl(output: string): string {
  const match = output.match(/https?:\/\/\S+/);
  if (!match) {
    throw new Error(`Unable to find pull request URL in command output:\n${output}`);
  }
  return match[0].replace(/[),.;]+$/, "");
}

export function getRemoteUrl(rootDir: string, remote: string): string {
  return runCommand(rootDir, "git", ["remote", "get-url", remote]);
}

export function detectGitProviderFromRemoteUrl(remoteUrl: string): HostedGitProvider | null {
  const normalized = remoteUrl.toLowerCase();
  if (normalized.includes("github.com")) return "github";
  if (
    normalized.includes("dev.azure.com") ||
    normalized.includes("visualstudio.com") ||
    normalized.includes("ssh.dev.azure.com")
  ) {
    return "azure-devops";
  }
  if (normalized.includes("gitlab")) return "gitlab";
  return null;
}

export function resolveGitProvider(rootDir: string, provider: GitProvider | undefined, remote: string): HostedGitProvider {
  if (provider && provider !== "auto") return provider;
  const remoteUrl = getRemoteUrl(rootDir, remote);
  const detected = detectGitProviderFromRemoteUrl(remoteUrl);
  if (!detected) {
    throw new Error(`Unable to detect git provider from remote '${remote}' (${remoteUrl})`);
  }
  return detected;
}

export function pushBranchToRemote(rootDir: string, remote: string, branch: string): void {
  runCommand(rootDir, "git", ["push", "--set-upstream", "--force-with-lease", remote, `${branch}:${branch}`]);
}

interface AzureRemoteContext {
  organizationUrl: string;
  project: string;
  repository: string;
}

function parseAzureRemote(remoteUrl: string): AzureRemoteContext {
  const sshMatch = remoteUrl.match(/^git@ssh\.dev\.azure\.com:v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (sshMatch) {
    return {
      organizationUrl: `https://dev.azure.com/${sshMatch[1]}`,
      project: sshMatch[2],
      repository: sshMatch[3],
    };
  }

  const parsed = new URL(remoteUrl);
  if (parsed.hostname.endsWith("dev.azure.com")) {
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length >= 4 && segments[2] === "_git") {
      return {
        organizationUrl: `https://dev.azure.com/${segments[0]}`,
        project: segments[1],
        repository: segments[3].replace(/\.git$/i, ""),
      };
    }
  }

  if (parsed.hostname.endsWith("visualstudio.com")) {
    const organization = parsed.hostname.split(".")[0];
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length >= 3 && segments[1] === "_git") {
      return {
        organizationUrl: `https://dev.azure.com/${organization}`,
        project: segments[0],
        repository: segments[2].replace(/\.git$/i, ""),
      };
    }
  }

  throw new Error(`Unable to parse Azure DevOps remote URL: ${remoteUrl}`);
}

function createGitHubPullRequest(request: PullRequestRequest): PullRequestInfo {
  const output = runCommand(request.rootDir, "gh", [
    "pr",
    "create",
    "--head",
    request.sourceBranch,
    "--base",
    request.targetBranch,
    "--title",
    request.title,
    "--body",
    request.body,
  ]);
  return { provider: "github", url: extractFirstUrl(output) };
}

function createGitLabPullRequest(request: PullRequestRequest): PullRequestInfo {
  const output = runCommand(request.rootDir, "glab", [
    "mr",
    "create",
    "--source-branch",
    request.sourceBranch,
    "--target-branch",
    request.targetBranch,
    "--title",
    request.title,
    "--description",
    request.body,
  ]);
  return { provider: "gitlab", url: extractFirstUrl(output) };
}

function createAzurePullRequest(request: PullRequestRequest): PullRequestInfo {
  const remoteUrl = getRemoteUrl(request.rootDir, request.remote);
  const azure = parseAzureRemote(remoteUrl);
  const output = runCommand(request.rootDir, "az", [
    "repos",
    "pr",
    "create",
    "--organization",
    azure.organizationUrl,
    "--project",
    azure.project,
    "--repository",
    azure.repository,
    "--source-branch",
    normalizeBranchRef(request.sourceBranch),
    "--target-branch",
    normalizeBranchRef(request.targetBranch),
    "--title",
    request.title,
    "--description",
    request.body,
    "--output",
    "json",
  ]);

  const parsed = JSON.parse(output) as { pullRequestId?: number };
  if (!parsed.pullRequestId) {
    throw new Error(`Azure DevOps PR creation did not return a pullRequestId:\n${output}`);
  }

  return {
    provider: "azure-devops",
    url: `${azure.organizationUrl}/${azure.project}/_git/${azure.repository}/pullrequest/${parsed.pullRequestId}`,
  };
}

export function createHostedPullRequest(
  rootDir: string,
  provider: HostedGitProvider,
  request: PullRequestRequest,
): PullRequestInfo {
  switch (provider) {
    case "github":
      return createGitHubPullRequest(request);
    case "gitlab":
      return createGitLabPullRequest(request);
    case "azure-devops":
      return createAzurePullRequest(request);
  }
}