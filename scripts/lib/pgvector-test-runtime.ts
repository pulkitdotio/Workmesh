import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  copyFileSync,
} from "node:fs";
import { resolve, join, sep } from "node:path";
import { spawnSync } from "node:child_process";
const filename = "pgvector-0.8.2-h2466b09_0.conda";
const checksum =
  "60b27444ab245cb0fc0b689d537af3ea51211e1e623909c6f916814aaf70ac4f";
// Official pgvector docs list conda-forge as a Windows distribution. This build
// targets PostgreSQL 16. Keep it out of the application and the PG17 live project.
export async function installTestVector(nativeRoot: string) {
  const cache = resolve(".tmp/pg-vector-tools/vector-package");
  for (const target of [resolve(nativeRoot), cache])
    if (!target.startsWith(resolve(".tmp") + sep))
      throw new Error("Test runtime must remain in ignored .tmp");
  const stamp = join(cache, "verified-sha256");
  if (
    existsSync(stamp) &&
    readFileSync(stamp, "utf8") === checksum &&
    existsSync(join(nativeRoot, "lib/vector.dll"))
  )
    return;
  mkdirSync(cache, { recursive: true });
  const response = await fetch(
    "https://conda.anaconda.org/conda-forge/win-64/" + filename,
    { signal: AbortSignal.timeout(30000) },
  );
  if (!response.ok) throw new Error("Vector package download failed");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== checksum)
    throw new Error("Vector package checksum mismatch");
  const archive = join(cache, filename);
  writeFileSync(archive, bytes);
  function extract(path: string) {
    const listing = spawnSync("tar", ["-tf", path], {
      encoding: "utf8",
      windowsHide: true,
    });
    if (
      listing.status !== 0 ||
      listing.stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .some(
          (name) =>
            /^[\\/]|^[a-z]:/i.test(name) || name.split(/[\\/]/).includes(".."),
        )
    )
      throw new Error("Unsafe archive entry");
    const result = spawnSync("tar", ["-xf", path, "-C", cache], {
      windowsHide: true,
    });
    if (result.status !== 0)
      throw new Error("Vector archive extraction failed");
  }
  extract(archive);
  extract(join(cache, "pkg-" + filename.replace(/\.conda$/, ".tar.zst")));
  copyFileSync(
    join(cache, "Library/lib/vector.dll"),
    join(nativeRoot, "lib/vector.dll"),
  );
  for (const name of readdirSync(join(cache, "Library/share/extension")))
    if (/^vector(?:\.control|--[0-9.\-]+\.sql)$/.test(name))
      copyFileSync(
        join(cache, "Library/share/extension", name),
        join(nativeRoot, "share/extension", name),
      );
  writeFileSync(stamp, checksum);
  console.log(
    "Verified isolated pgvector 0.8.2 runtime (PostgreSQL 16.15); no service installed.",
  );
}
