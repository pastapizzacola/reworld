// Incremental Obsidian sync tool for integrating REWORLD-Notes into a parent vault (e.g. 開放世界專題\REWORLD\)
// Zero external dependencies. Always skips .obsidian/ and protects existing personal playtest notes.
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, relative, resolve } from "node:path";

const DEFAULT_VAULT_ROOT = "[填入你的開放世界專題路徑]";
const DEFAULT_SUBFOLDER = "REWORLD";
const SOURCE_DIR = resolve("REWORLD-Notes");

function printUsage() {
  console.log(`
RE:WORLD Obsidian 增量同步工具

用法：
  node scripts/sync-obsidian.mjs --vault "<你的開放世界專題母保管庫路徑>"
  node scripts/sync-obsidian.mjs --target "<完整目標 REWORLD 子資料夾路徑>"
  node scripts/sync-obsidian.mjs --dry-run --vault "<路徑>"

亦可透過環境變數指定：
  REWORLD_OBSIDIAN_VAULT   母保管庫路徑（會自動附加 \\${DEFAULT_SUBFOLDER}）
  REWORLD_OBSIDIAN_TARGET  直接指定目標資料夾

選項：
  --canvas-prefix <前綴>   Canvas 節點相對母保管庫的子資料夾前綴（預設：目標資料夾名稱；設為 "" 則不加前綴）
  --dry-run                僅預覽將執行的動作，不實際寫入檔案

保護規則：
  - 永遠略過 .obsidian/
  - 永遠不刪除目標資料夾中額外的使用者自建筆記
  - 若目標已存在個人手寫筆記（例如 REWORLD-我的試玩.md / 我的試玩.md），一律略過不覆蓋
`.trim());
}

function parseArgs(argv) {
  let vault = process.env.REWORLD_OBSIDIAN_VAULT || "";
  let target = process.env.REWORLD_OBSIDIAN_TARGET || "";
  let dryRun = false;
  let canvasPrefix = null;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") dryRun = true;
    else if (a === "--help" || a === "-h") {
      printUsage();
      process.exit(0);
    } else if (a === "--vault" && argv[i + 1]) {
      vault = argv[++i];
    } else if (a === "--target" && argv[i + 1]) {
      target = argv[++i];
    } else if (a === "--canvas-prefix" && argv[i + 1] !== undefined) {
      canvasPrefix = argv[++i];
    }
  }

  let destDir = "";
  if (target) {
    destDir = resolve(target);
  } else if (vault) {
    destDir = join(resolve(vault), DEFAULT_SUBFOLDER);
  } else {
    destDir = `${DEFAULT_VAULT_ROOT}\\${DEFAULT_SUBFOLDER}`;
  }

  if (
    !destDir ||
    destDir.includes("[填入你的開放世界專題路徑]") ||
    DEFAULT_VAULT_ROOT === vault
  ) {
    console.error("尚未指定有效的「開放世界專題」Obsidian 保管庫路徑。");
    console.log("");
    printUsage();
    process.exit(1);
  }

  const resolvedPrefix =
    canvasPrefix !== null
      ? canvasPrefix.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")
      : target
        ? basename(destDir)
        : DEFAULT_SUBFOLDER;

  return { destDir, dryRun, canvasPrefix: resolvedPrefix };
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function isProtectedPersonalNote(relPosix) {
  const name = basename(relPosix);
  return name.includes("我的試玩") && name.endsWith(".md");
}

function walkSource(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (entry === ".obsidian") continue;
    const fp = join(dir, entry);
    const st = statSync(fp);
    if (st.isDirectory()) out.push(...walkSource(fp));
    else out.push(fp);
  }
  return out;
}

function transformCanvas(buf, canvasPrefix) {
  if (!canvasPrefix) return buf;
  const data = JSON.parse(buf.toString("utf8"));
  for (const node of data.nodes || []) {
    if (node.type === "file" && typeof node.file === "string") {
      const normalized = node.file.replace(/\\/g, "/").replace(/^\/+/, "");
      if (!normalized.startsWith(canvasPrefix + "/")) {
        node.file = `${canvasPrefix}/${normalized}`;
      }
    }
  }
  return Buffer.from(JSON.stringify(data, null, 2) + "\n", "utf8");
}

const { destDir, dryRun, canvasPrefix } = parseArgs(process.argv.slice(2));

if (!existsSync(SOURCE_DIR)) {
  console.error(`找不到來源目錄：${SOURCE_DIR}`);
  process.exit(1);
}

const files = walkSource(SOURCE_DIR).sort();
let copied = 0;
let updated = 0;
let unchanged = 0;
let protectedSkipped = 0;

console.log(`來源：${SOURCE_DIR}`);
console.log(`目標：${destDir}`);
console.log(`Canvas 前綴：${canvasPrefix || "(無)"}`);
console.log(`模式：${dryRun ? "預覽 (dry-run)" : "實際寫入"}\n`);

for (const srcFp of files) {
  const rel = relative(SOURCE_DIR, srcFp).replace(/\\/g, "/");
  const destFp = join(destDir, rel);
  const exists = existsSync(destFp);

  if (exists && isProtectedPersonalNote(rel)) {
    console.log(`[保護略過] ${rel}`);
    protectedSkipped++;
    continue;
  }

  let payload = readFileSync(srcFp);
  if (rel.endsWith(".canvas")) {
    payload = transformCanvas(payload, canvasPrefix);
  }

  if (exists) {
    const existingBuf = readFileSync(destFp);
    if (sha256(existingBuf) === sha256(payload)) {
      unchanged++;
      continue;
    }
    console.log(`[更新] ${rel}`);
    if (!dryRun) writeFileSync(destFp, payload);
    updated++;
  } else {
    console.log(`[新增] ${rel}`);
    if (!dryRun) {
      mkdirSync(join(destFp, ".."), { recursive: true });
      writeFileSync(destFp, payload);
    }
    copied++;
  }
}

console.log(
  `\n完成：新增 ${copied}、更新 ${updated}、未變動 ${unchanged}、個人筆記保護略過 ${protectedSkipped}。`,
);
