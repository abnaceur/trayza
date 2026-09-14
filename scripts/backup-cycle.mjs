import { spawn } from "node:child_process";
import { writeFile, readdir, readFile, rm } from "node:fs/promises";
import { basename, resolve } from "node:path";
const remote = process.env.HALL_BACKUP_REMOTE;
if (!remote || !/^[a-zA-Z0-9_-]+:[^\r\n]+$/.test(remote))
  throw new Error(
    "Configure an approved off-host rclone remote before scheduling backups",
  );
function run(command, args, capture = false) {
  return new Promise((yes, no) => {
    let output = "";
    const p = spawn(command, args, {
      stdio: ["ignore", capture ? "pipe" : "ignore", "pipe"],
    });
    p.stderr.resume();
    if (capture)
      p.stdout.on("data", (chunk) => {
        output += chunk;
        if (output.length > 100000) p.kill();
      });
    p.on("error", no);
    p.on("close", (code) =>
      code === 0
        ? yes(output)
        : no(
            new Error(
              `${command} failed; verify service connectivity and credentials; private diagnostics are suppressed`,
            ),
          ),
    );
  });
}
const days = Number(process.env.HALL_BACKUP_RETENTION_DAYS || 35);
if (!Number.isInteger(days) || days < 7 || days > 3650)
  throw new Error("Invalid backup retention");
const output = await run(
    process.execPath,
    ["scripts/backup.mjs", "create"],
    true,
  ),
  backup = JSON.parse(output.trim());
await run("rclone", [
  "copy",
  backup.directory,
  `${remote.replace(/\/$/, "")}/${basename(backup.directory)}`,
  "--immutable",
  "--checksum",
  "--retries",
  "3",
]);
await writeFile(
  resolve(backup.directory, "replicated.json"),
  JSON.stringify({
    replicated_at: new Date().toISOString(),
    database_sha256: backup.database_sha256,
    assets_sha256: backup.assets_sha256,
  }) + "\n",
  { mode: 0o600 },
);
// Prune only old, successfully replicated directories created by this tool.
const root = resolve(process.env.HALL_BACKUP_DIR || ".hall-backups");
for (const folder of await readdir(root))
  if (/^hall-\d+-[a-f\d]+$/.test(folder)) {
    try {
      const m = JSON.parse(
        await readFile(resolve(root, folder, "manifest.json"), "utf8"),
      );
      await readFile(resolve(root, folder, "replicated.json"));
      if (Date.now() - Date.parse(m.created_at) > days * 86400000)
        await rm(resolve(root, folder), { recursive: true });
    } catch {}
  }
console.log(
  JSON.stringify({ event: "backup.replicated", created_at: backup.created_at }),
);
