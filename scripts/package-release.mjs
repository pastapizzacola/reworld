// Release packager for RE:WORLD v0.2.0 — pure Node + Windows PowerShell Compress-Archive & SHA-256
// Strictly excludes node_modules/, .git/, _release/, .env*, caches, and REWORLD-v0.1.2-ref/.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(".");
const RELEASE = resolve("_release");
const STAGE = resolve("_release/_stage_v020");

if (existsSync(STAGE)) rmSync(STAGE, { recursive: true, force: true });
mkdirSync(RELEASE, { recursive: true });
mkdirSync(STAGE, { recursive: true });

const INCLUDE_DIRS = ["src", "scripts", "tests", "dist", "evidence/v0.2.0", "evidence/v0.2.1", "evidence/v0.2.2", "evidence/v0.4.0", "REWORLD-Notes"];
const INCLUDE_FILES = [
  "index.html",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "vite.config.ts",
  "REWORLD-v0.4.0.html",
  "README.md",
  "CHANGELOG.md",
  "HANDOFF.md",
  "CODEX_HANDOFF.md",
  "AGENTS.md",
  "GAME_DESIGN.md",
  "UI_RESEARCH.md",
  "TEST_REPORT.md",
  "SOLUTION.md",
  "THREE-LICENSE.txt",
  "THIRD_PARTY_NOTICES.txt",
];

function copyFiltered(src, dest) {
  cpSync(src, dest, {
    recursive: true,
    filter: (p) => {
      const name = p.split(/[\\/]/).pop() || "";
      if (name === "node_modules" || name === ".git" || name === "_release") return false;
      if (name.startsWith(".env")) return false;
      if (name === "REWORLD-v0.1.2-ref" || name === "REWORLD-Silver") return false;
      return true;
    },
  });
}

for (const d of INCLUDE_DIRS) {
  const s = join(ROOT, d);
  if (!existsSync(s)) throw new Error(`Required directory missing: ${d}`);
  copyFiltered(s, join(STAGE, d));
}
for (const f of INCLUDE_FILES) {
  const s = join(ROOT, f);
  if (!existsSync(s)) throw new Error(`Required file missing: ${f}`);
  mkdirSync(join(STAGE, f, ".."), { recursive: true });
  cpSync(s, join(STAGE, f));
}

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const fp = join(dir, entry);
    const st = statSync(fp);
    if (st.isDirectory()) out.push(...listFiles(fp));
    else out.push(fp);
  }
  return out;
}

const files = listFiles(STAGE).sort();
const sums = files.map((fp) => {
  const hash = createHash("sha256").update(readFileSync(fp)).digest("hex");
  const rel = relative(STAGE, fp).replace(/\\/g, "/");
  return `${hash}  ${rel}`;
});
writeFileSync(join(STAGE, "SHA256SUMS"), sums.join("\n") + "\n", "utf8");
console.log(`Generated SHA256SUMS (${sums.length} files)`);

const psZip = (srcDir, zipPath, includeRootDir = false) => {
  if (existsSync(zipPath)) rmSync(zipPath, { force: true });
  const inc = includeRootDir ? "$true" : "$false";
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${srcDir.replace(/'/g, "''")}', '${zipPath.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, ${inc})`,
    ],
    { stdio: "inherit" },
  );
};

// 1. Main release archive (contents of stage at zip root)
psZip(STAGE, join(RELEASE, "REWORLD-v0.4.0.zip"), false);
// 2. Obsidian-only archive (preserving REWORLD-Notes/ root folder)
psZip(join(STAGE, "REWORLD-Notes"), join(RELEASE, "REWORLD-v0.4.0-Obsidian.zip"), true);
// 3. Standalone HTML + key handoff doc copies
cpSync(join(ROOT, "REWORLD-v0.4.0.html"), join(RELEASE, "REWORLD-v0.4.0.html"));
cpSync(join(ROOT, "HANDOFF.md"), join(RELEASE, "HANDOFF.md"));
cpSync(join(ROOT, "CODEX_HANDOFF.md"), join(RELEASE, "CODEX_HANDOFF.md"));
cpSync(join(ROOT, "TEST_REPORT.md"), join(RELEASE, "TEST_REPORT.md"));

// Clean staging folder
rmSync(STAGE, { recursive: true, force: true });

console.log("\nRelease artifacts in _release/:");
for (const entry of readdirSync(RELEASE).sort()) {
  const st = statSync(join(RELEASE, entry));
  console.log(`  ${entry} (${Math.round(st.size / 1024)} KB)`);
}
