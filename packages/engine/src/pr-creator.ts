import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import type { MergeResult, Task, TaskStore } from "@kb/core";
import type { WorktreePool } from "./worktree-pool.js";
import { mergerLog } from "./logger.js";
import { findWorktreeUser } from "./merger.js";
import { createHostedPullRequest, pushBranchToRemote, resolveGitProvider } from "./git-provider.js";

export interface PullRequestOptions {
  pool?: WorktreePool;
}

function getCurrentBranch(rootDir: string, remote: string): string {
  const current = execSync("git branch --show-current", {
    cwd: rootDir,
    encoding: "utf-8",
  }).trim();
  if (current) return current;

  const remoteHead = execSync(`git symbolic-ref refs/remotes/${remote}/HEAD --short`, {
    cwd: rootDir,
    encoding: "utf-8",
  }).trim();
  return remoteHead.replace(new RegExp(`^${remote}/`), "");
}

function summarizeTask(task: Task): string {
  const line = task.title?.trim() || task.description.trim().split(/\r?\n/, 1)[0] || task.id;
  return line.length > 90 ? `${line.slice(0, 87)}...` : line;
}

function buildPullRequestBody(task: Task): string {
  const parts = [
    `## Task`,
    `${task.id}: ${task.title || summarizeTask(task)}`,
    "",
    "## Summary",
    task.description.trim(),
  ];

  if (task.steps.length > 0) {
    parts.push("", "## Steps");
    for (const step of task.steps) {
      const marker = step.status === "done" ? "[x]" : "[ ]";
      parts.push(`- ${marker} ${step.name}`);
    }
  }

  return parts.join("\n").trim();
}

async function completeTask(
  store: TaskStore,
  taskId: string,
  result: MergeResult,
  pullRequestUrl?: string,
): Promise<void> {
  await store.updateTask(taskId, pullRequestUrl
    ? { status: null, pullRequestUrl }
    : { status: null });
  const task = await store.moveTask(taskId, "done");
  result.task = task;
  store.emit("task:merged", result);
}

export async function createPullRequestForTask(
  store: TaskStore,
  rootDir: string,
  taskId: string,
  options: PullRequestOptions = {},
): Promise<MergeResult> {
  const task = await store.getTask(taskId);
  if (task.column !== "in-review") {
    throw new Error(
      `Cannot create pull request for ${taskId}: task is in '${task.column}', must be in 'in-review'`,
    );
  }

  const branch = `kb/${taskId.toLowerCase()}`;
  const worktreePath = task.worktree;
  const settings = await store.getSettings();
  const remote = settings.gitRemote || "origin";
  const result: MergeResult = {
    task,
    branch,
    strategy: "pull-request",
    merged: false,
    worktreeRemoved: false,
    branchDeleted: false,
  };

  try {
    execSync(`git rev-parse --verify "${branch}"`, {
      cwd: rootDir,
      stdio: "pipe",
    });
  } catch {
    result.error = `Branch '${branch}' not found — moving to done without creating a pull request`;
    await completeTask(store, taskId, result, task.pullRequestUrl);
    return result;
  }

  await store.updateTask(taskId, { status: "creating pull request" });

  const baseBranch = getCurrentBranch(rootDir, remote);
  const title = `${task.id}: ${summarizeTask(task)}`;
  const body = buildPullRequestBody(task);
  const provider = resolveGitProvider(rootDir, settings.gitProvider, remote);

  mergerLog.log(`${taskId}: pushing ${branch} to ${remote} and creating ${provider} pull request`);

  pushBranchToRemote(rootDir, remote, branch);
  const pullRequest = createHostedPullRequest(rootDir, provider, {
    rootDir,
    remote,
    sourceBranch: branch,
    targetBranch: baseBranch,
    title,
    body,
  });

  result.pullRequestUrl = pullRequest.url;

  if (worktreePath && existsSync(worktreePath)) {
    const otherUser = await findWorktreeUser(store, worktreePath, taskId);
    if (otherUser) {
      mergerLog.log(`Worktree retained — still needed by ${otherUser}`);
      result.worktreeRemoved = false;
    } else if (options.pool && settings.recycleWorktrees) {
      options.pool.release(worktreePath);
      result.worktreeRemoved = false;
    } else {
      try {
        execSync(`git worktree remove "${worktreePath}" --force`, {
          cwd: rootDir,
          stdio: "pipe",
        });
        result.worktreeRemoved = true;
      } catch {
        // non-fatal
      }
    }
  }

  await completeTask(store, taskId, result, pullRequest.url);
  return result;
}