import { mkdir, writeFile, readFile, chmod } from "node:fs/promises";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
const tools = [
  [
    "grype",
    "anchore/grype",
    "0.118.0",
    "amd64",
    "1d444c5e7360471815f7158f71935fcecc68a3c417d85c7344f770854300bba2",
  ],
  [
    "syft",
    "anchore/syft",
    "1.51.1",
    "amd64",
    "8fcb33017a0dc1058298c923c436d19dfa68ae93968e0b423248542e3afb9fc3",
  ],
  [
    "gitleaks",
    "gitleaks/gitleaks",
    "8.30.1",
    "x64",
    "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb",
  ],
];
if (process.platform !== "linux" || process.arch !== "x64")
  throw new Error(
    "Pinned scanner installer supports Linux x64; use the published release for your platform",
  );
await mkdir(".hall-tools", { recursive: true, mode: 0o700 });
for (const [name, repo, version, arch, hash] of tools) {
  const archive = `.hall-tools/${name}.tar.gz`,
    url = `https://github.com/${repo}/releases/download/v${version}/${name}_${version}_linux_${arch}.tar.gz`;
  let data;
  try {
    data = await readFile(archive);
  } catch {
    const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`Cannot download ${name}`);
    data = Buffer.from(await r.arrayBuffer());
  }
  if (createHash("sha256").update(data).digest("hex") !== hash)
    throw new Error(`${name} checksum mismatch`);
  await writeFile(archive, data, { mode: 0o600 });
  const r = spawnSync("tar", ["-xzf", archive, "-C", ".hall-tools", name], {
    stdio: "inherit",
  });
  if (r.status !== 0) throw new Error(`Cannot extract ${name}`);
  await chmod(`.hall-tools/${name}`, 0o700);
  console.log(`${name} ${version}: verified published archive checksum`);
}
