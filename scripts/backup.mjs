import { spawn } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  mkdir,
  readFile,
  writeFile,
  appendFile,
  stat,
  mkdtemp,
  rm,
  rename,
  open,
  readdir,
} from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
const keyText = process.env.HALL_BACKUP_KEY || "";
if (!/^[a-f\d]{64}$/i.test(keyText))
  throw new Error(
    "Configure a separate 32-byte hex HALL_BACKUP_KEY; retain it outside backup storage",
  );
const key = Buffer.from(keyText, "hex");
const compose = [
  "compose",
  ...(process.env.HALL_COMPOSE_FILE
    ? ["-f", resolve(process.env.HALL_COMPOSE_FILE)]
    : []),
  ...(process.env.HALL_COMPOSE_PROJECT
    ? ["-p", process.env.HALL_COMPOSE_PROJECT]
    : []),
];
const user = process.env.HALL_BACKUP_DB_USER || "hall",
  database = process.env.HALL_BACKUP_DB || "hall";
if (
  !/^[a-z][a-z0-9_]{0,62}$/.test(user) ||
  !/^[a-z][a-z0-9_]{0,62}$/.test(database)
)
  throw new Error("Invalid backup database identifier");
function child(command, args) {
  const p = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
  // Never print database diagnostics which may contain private row values.
  p.stderr.resume();
  const done = new Promise((yes, no) => {
    p.on("error", no);
    p.on("close", (code) =>
      code === 0 ? yes() : no(new Error(`${command} failed (${code})`)),
    );
  });
  void done.catch(() => {});
  return { p, done };
}
const pg = (args) =>
  child("docker", [...compose, "exec", "-T", "postgres", ...args]);
async function fileHash(path) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest("hex");
}
async function encrypt(input, path) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("hall-backup-v1"));
  await writeFile(path, Buffer.concat([Buffer.from("HALLBK01"), iv]), {
    mode: 0o600,
    flag: "wx",
  });
  await pipeline(input, cipher, createWriteStream(path, { flags: "a" }));
  await appendFile(path, cipher.getAuthTag());
  return fileHash(path);
}
async function decrypt(path, destination, expectedHash) {
  const size = (await stat(path)).size;
  if (size < 36 || (await fileHash(path)) !== expectedHash)
    throw new Error("Backup integrity check failed");
  const file = await open(path, "r"),
    header = Buffer.alloc(20),
    tag = Buffer.alloc(16);
  try {
    await file.read(header, 0, 20, 0);
    await file.read(tag, 0, 16, size - 16);
  } finally {
    await file.close();
  }
  if (header.subarray(0, 8).toString() !== "HALLBK01")
    throw new Error("Backup format is invalid");
  const cipher = createDecipheriv("aes-256-gcm", key, header.subarray(8, 20));
  cipher.setAAD(Buffer.from("hall-backup-v1"));
  cipher.setAuthTag(tag);
  await pipeline(
    createReadStream(path, { start: 20, end: size - 17 }),
    cipher,
    createWriteStream(destination, { mode: 0o600, flags: "wx" }),
  );
  // No restore command runs until GCM authentication has completed.
}
const action = process.argv[2];
if (action === "create") {
  const root = resolve(process.env.HALL_BACKUP_DIR || ".hall-backups");
  await mkdir(root, { recursive: true, mode: 0o700 });
  const folder = await mkdtemp(join(root, ".pending-"));
  let published = false;
  try {
    const dump = pg([
      "pg_dump",
      "-U",
      user,
      "-d",
      database,
      "--format=custom",
      "--no-owner",
      "--no-acl",
    ]);
    dump.p.stdin.end();
    const dbHash = await encrypt(dump.p.stdout, join(folder, "database.enc"));
    await dump.done;
    const assets = resolve(
      process.env.HALL_ASSET_DIR ||
        "apps/backend/packages/api/private/hall-assets",
    );
    const service = process.env.HALL_ASSET_SERVICE;
    if (service && !/^[a-z][a-z0-9-]*$/.test(service))
      throw new Error("Invalid asset service");
    if (!service && !(await stat(assets)).isDirectory())
      throw new Error("Asset directory is required for a complete backup");
    const archive = service
      ? child("docker", [
          ...compose,
          "exec",
          "-T",
          service,
          "tar",
          "-C",
          process.env.HALL_ASSET_DIR || "/data/assets",
          "-cf",
          "-",
          ".",
        ])
      : child("tar", ["-C", assets, "-cf", "-", "."]);
    archive.p.stdin.end();
    const assetHash = await encrypt(
      archive.p.stdout,
      join(folder, "assets.enc"),
    );
    await archive.done;
    const manifest = {
      format: 1,
      created_at: new Date().toISOString(),
      database_sha256: dbHash,
      assets_sha256: assetHash,
      key_fingerprint: createHash("sha256")
        .update(key)
        .digest("hex")
        .slice(0, 16),
    };
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify(manifest, null, 2) + "\n",
      { mode: 0o600 },
    );
    const destination = join(
      root,
      `hall-${Date.now()}-${randomBytes(3).toString("hex")}`,
    );
    await rename(folder, destination);
    published = true;
    console.log(
      JSON.stringify({
        event: "backup.created",
        directory: destination,
        ...manifest,
      }),
    );
  } finally {
    if (!published) await rm(folder, { recursive: true, force: true });
  }
} else if (action === "drill") {
  if (!process.argv[3]) throw new Error("Pass the encrypted backup directory");
  const folder = resolve(process.argv[3]),
    manifest = JSON.parse(
      await readFile(join(folder, "manifest.json"), "utf8"),
    );
  if (manifest.format !== 1) throw new Error("Unsupported backup format");
  const temporary = await mkdtemp(join(tmpdir(), "hall-restore-")),
    drill = `hall_restore_${randomBytes(8).toString("hex")}`;
  let created = false;
  const start = Date.now();
  try {
    await decrypt(
      join(folder, "database.enc"),
      join(temporary, "db.dump"),
      manifest.database_sha256,
    );
    await decrypt(
      join(folder, "assets.enc"),
      join(temporary, "assets.tar"),
      manifest.assets_sha256,
    );
    const checkTar = child("tar", ["-tf", join(temporary, "assets.tar")]);
    checkTar.p.stdin.end();
    checkTar.p.stdout.resume();
    await checkTar.done;
    const assetDirectory = join(temporary, "assets");
    await mkdir(assetDirectory, { mode: 0o700 });
    const extraction = child("tar", [
      "-xf",
      join(temporary, "assets.tar"),
      "-C",
      assetDirectory,
      "--no-same-owner",
      "--no-same-permissions",
    ]);
    extraction.p.stdin.end();
    extraction.p.stdout.resume();
    await extraction.done;
    const restoredAssets = (
      await readdir(assetDirectory, { recursive: true, withFileTypes: true })
    ).filter((entry) => entry.isFile()).length;
    const create = pg(["createdb", "-U", user, "-T", "template0", drill]);
    create.p.stdin.end();
    create.p.stdout.resume();
    await create.done;
    created = true;
    const restore = pg([
      "pg_restore",
      "-U",
      user,
      "-d",
      drill,
      "--no-owner",
      "--no-acl",
      "--exit-on-error",
    ]);
    restore.p.stdout.resume();
    await pipeline(
      createReadStream(join(temporary, "db.dump")),
      restore.p.stdin,
    );
    await restore.done;
    const sql = `select json_build_object('master_orders',(select count(*) from hall_master_order),'ledger_entries',(select count(*) from hall_ledger_entry),'unbalanced_journals',(select count(*) from (select journal_id from hall_ledger_entry group by journal_id having sum(debit_fils - credit_fils) <> 0) x));`;
    const verify = pg([
      "psql",
      "-U",
      user,
      "-d",
      drill,
      "-X",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      sql,
    ]);
    verify.p.stdin.end();
    let output = "";
    for await (const b of verify.p.stdout) output += b;
    await verify.done;
    const result = JSON.parse(output);
    if (result.unbalanced_journals !== 0)
      throw new Error("Restored ledger is unbalanced");
    console.log(
      JSON.stringify({
        event: "backup.restore_drill_passed",
        restored_asset_files: restoredAssets,
        duration_ms: Date.now() - start,
        backup_created_at: manifest.created_at,
        ...result,
      }),
    );
  } finally {
    if (created) {
      const drop = pg(["dropdb", "-U", user, drill]);
      drop.p.stdin.end();
      drop.p.stdout.resume();
      await drop.done;
    }
    await rm(temporary, { recursive: true, force: true });
  }
} else if (action === "export") {
  if (!process.argv[3] || !process.argv[4])
    throw new Error(
      "Pass encrypted backup and a NEW private recovery directory",
    );
  const folder = resolve(process.argv[3]),
    destination = resolve(process.argv[4]);
  const manifest = JSON.parse(
    await readFile(join(folder, "manifest.json"), "utf8"),
  );
  if (manifest.format !== 1) throw new Error("Unsupported backup format");
  await mkdir(destination, { mode: 0o700 });
  let verified = false;
  try {
    await decrypt(
      join(folder, "database.enc"),
      join(destination, "database.dump"),
      manifest.database_sha256,
    );
    await decrypt(
      join(folder, "assets.enc"),
      join(destination, "assets.tar"),
      manifest.assets_sha256,
    );
    verified = true;
    console.log(
      JSON.stringify({
        event: "backup.recovery_export_verified",
        directory: destination,
        backup_created_at: manifest.created_at,
      }),
    );
  } finally {
    if (!verified) await rm(destination, { recursive: true, force: true });
  }
} else
  throw new Error(
    "Usage: node scripts/backup.mjs create | drill <backup> | export <backup> <new-private-directory>",
  );
