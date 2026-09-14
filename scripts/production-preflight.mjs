import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { releaseEvidenceChecks } from "./lib/release-evidence.mjs";
import { validateRuntime } from "../apps/backend/packages/api/src/lib/runtime-config.ts";

const failures = [];
try { validateRuntime({ ...process.env, NODE_ENV: "production" }); }
catch { failures.push("PRODUCTION_RUNTIME_CONFIGURATION_INVALID"); }
const path = process.argv[2];
let evidence;
try {
  if (!path) throw new Error();
  evidence = JSON.parse(await readFile(path, "utf8"));
  failures.push(...releaseEvidenceChecks(evidence));
} catch { failures.push("RELEASE_EVIDENCE_FILE_REQUIRED"); }
const commit = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" });
const status = spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" });
if (commit.status !== 0 || evidence?.commit !== commit.stdout.trim()) failures.push("EVIDENCE_RELEASE_COMMIT_MISMATCH");
if (status.status !== 0 || status.stdout.trim()) failures.push("UNCOMMITTED_RELEASE_CHANGES");
if (!process.env.HALL_BACKUP_REMOTE) failures.push("OFFHOST_BACKUP_REMOTE_REQUIRED");
if (!process.env.HALL_BACKUP_KEY || !/^[a-f0-9]{64}$/i.test(process.env.HALL_BACKUP_KEY)) failures.push("BACKUP_RECOVERY_KEY_REQUIRED");
// Emit codes only. Evidence references, credentials and runtime values are private.
console.log(JSON.stringify({ ready_for_owner_review: failures.length === 0, failures,
  notice: "Recorded sign-offs require human verification. This command does not activate ordering, transfer funds or certify a payment provider." }, null, 2));
process.exitCode = failures.length ? 1 : 0;
