import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { installTestVector } from "./lib/pgvector-test-runtime";

// Optional portable runner for this Windows workspace. No runtime dependency,
// global installation, system service, Supabase URL, or existing DB is used.
async function main() {
  if (process.platform !== "win32" || process.arch !== "x64")
    throw new Error(
      "Use TEST_DATABASE_URL and test:integration on this platform; portable runner supports Windows x64.",
    );
  const cache = resolve(".tmp/pg-vector-tools");
  const entry = join(
    cache,
    "node_modules/@embedded-postgres/windows-x64/dist/index.js",
  );
  if (!existsSync(entry)) {
    if (!process.env.npm_execpath)
      throw new Error("Run through npm run test:integration:local");
    const installed = spawnSync(
      process.execPath,
      [
        process.env.npm_execpath,
        "install",
        "--prefix",
        cache,
        "--no-save",
        "--package-lock=false",
        "@embedded-postgres/windows-x64@16.15.0-beta.19",
        "--no-fund",
      ],
      { windowsHide: true, stdio: "inherit", timeout: 120000 },
    );
    if (installed.status !== 0)
      throw new Error("Portable runtime download failed");
  }
  const binaries = (await import(pathToFileURL(entry).href)) as {
    initdb: string;
    pg_ctl: string;
  };
  await installTestVector(
    join(cache, "node_modules/@embedded-postgres/windows-x64/native"),
  );
  const root = resolve(`.tmp/postgres-test-${randomUUID()}`);
  const data = join(root, "data");
  mkdirSync(root, { recursive: true });
  const password = randomBytes(30).toString("base64url");
  const pwfile = join(root, "password.txt");
  writeFileSync(pwfile, password, { mode: 0o600 });
  const run = (binary: string, args: string[]) => {
    const result = spawnSync(binary, args, {
      windowsHide: true,
      encoding: "utf8",
      timeout: 30000,
    });
    if (result.status !== 0)
      throw new Error(
        "Portable PostgreSQL process failed; inspect ignored local logs",
      );
  };
  let started = false;
  try {
    run(binaries.initdb, [
      "-D",
      data,
      "--username=postgres",
      `--pwfile=${pwfile}`,
      "--auth=scram-sha-256",
      "--encoding=UTF8",
      "--no-locale",
    ]);
    run(binaries.pg_ctl, [
      "start",
      "-D",
      data,
      "-l",
      join(root, "server.log"),
      "-o",
      "-h 127.0.0.1 -p 55432",
      "-w",
      "-t",
      "15",
    ]);
    started = true;
    const client = new Client({
      host: "127.0.0.1",
      port: 55432,
      user: "postgres",
      password,
      database: "postgres",
    });
    try {
      await client.connect();
      await client.query("CREATE DATABASE ai_work_os_test");
    } finally {
      await client.end();
    }
    const result = spawnSync(
      process.execPath,
      process.argv.includes("--benchmark")
        ? [
            "--conditions=react-server",
            "--import",
            "tsx",
            "scripts/benchmark-backend.ts",
          ]
        : [
            "node_modules/vitest/vitest.mjs",
            "run",
            "--config",
            "vitest.integration.config.ts",
          ],
      {
        windowsHide: true,
        stdio: "inherit",
        env: {
          ...process.env,
          TEST_DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:55432/ai_work_os_test`,
        },
        timeout: 120000,
      },
    );
    process.exitCode = result.status ?? 1;
  } finally {
    if (started) {
      run(binaries.pg_ctl, [
        "stop",
        "-D",
        data,
        "-m",
        "fast",
        "-w",
        "-t",
        "15",
      ]);
      console.log(
        "Isolated portable PostgreSQL stopped. Data/logs remain ignored under .tmp; no service installed.",
      );
    }
  }
}
main().catch(() => {
  console.error(
    "Portable PostgreSQL integration runner failed. No application database was used. Check platform support and availability of local port 55432.",
  );
  process.exitCode = 1;
});
