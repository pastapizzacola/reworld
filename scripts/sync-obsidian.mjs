// Incremental Obsidian sync tool for integrating REWORLD-Notes into the parent vault
// Automatically detects the nearest ancestor directory containing .obsidian/ to compute canvas-prefix.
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
import { basename, dirname, join, relative, resolve } from "node:path";

const DEFAULT_TARGET_DIR =
  "C:\\Users\\user\\Documents\\Obsidian Vault\\mynote\\10-Projects\\開放世界專題\\REWORLD";
const DEFAULT_SUBFOLDER = "REWORLD";
const SOURCE_DIR = resolve("REWORLD-Notes");

function printUsage() {
  console.log(`
RE:WORLD Obsidian 增量同步工具

預設目標：
  ${DEFAULT_TARGET_DIR}

用法：
  npm run sync:obsidian -- --dry-run
  npm run sync:obsidian
  node scripts/sync-obsidian.mjs --vault "<母保管庫路徑>"
  node scripts/sync-obsidian.mjs --target "<完整目標 REWORLD 子資料夾路徑>"

亦可透過環境變數指定：
  REWORLD_OBSIDIAN_TARGET  直接指定目標資料夾
  REWORLD_OBSIDIAN_VAULT   母保管庫路徑（會自動附加 \\${DEFAULT_SUBFOLDER}）

選項：
  --canvas-prefix <前綴>   手動覆寫 Canvas 節點相對母保管庫的前綴（預設自動向上尋找 .obsidian 計算；設為 "" 則不加前綴）
  --dry-run                僅預覽將執行的動作，不實際寫入檔案

保護規則：
  - 永遠略過 .obsidian/
  - 永遠不刪除目標資料夾中額外的使用者自建筆記
  - 若目標已存在個人手寫筆記（例如 REWORLD-我的試玩.md / 我的試玩.md），一律略過不覆蓋
`.trim());
}

/**
 * Walk upward from startDir looking for the real Obsidian vault root (directory containing .obsidian).
 */
function findVaultRoot(startDir) {
  let current = resolve(startDir);
  while (true) {
    try {
      const candidate = join(current, ".obsidian");
      if (existsSync(candidate) && statSync(candidate).isDirectory()) {
        return current;
      }
    } catch {
      // Ignore unreadable ancestor directories and keep walking upward
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function normalizePrefix(raw) {
  return raw.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

function parseArgs(argv) {
  let vault = process.env.REWORLD_OBSIDIAN_VAULT || "";
  let target = process.env.REWORLD_OBSIDIAN_TARGET || "";
  let dryRun = false;
  let canvasPrefixArg = null;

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
      canvasPrefixArg = argv[++i];
    }
  }

  let destDir = DEFAULT_TARGET_DIR;
  if (target) {
    destDir = resolve(target);
  } else if (vault) {
    destDir = join(resolve(vault), DEFAULT_SUBFOLDER);
  }

  const vaultRoot = findVaultRoot(destDir);
  let canvasPrefix = "";
  let prefixSource = "";

  if (canvasPrefixArg !== null) {
    canvasPrefix = normalizePrefix(canvasPrefixArg);
    prefixSource = "手動指定 --canvas-prefix";
  } else if (vaultRoot) {
    canvasPrefix = normalizePrefix(relative(vaultRoot, destDir));
    prefixSource = "自動由 .obsidian 保管庫根目錄計算";
  } else {
    canvasPrefix = normalizePrefix(basename(destDir));
    prefixSource = "警告：未找到上層 .obsidian，改用目標資料夾名稱作為預設前綴";
  }

  return { destDir, dryRun, vaultRoot, canvasPrefix, prefixSource };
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

const { destDir, dryRun, vaultRoot, canvasPrefix, prefixSource } = parseArgs(
  process.argv.slice(2),
);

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
console.log(`偵測到保管庫根目錄：${vaultRoot || "(未找到 .obsidian)"}`);
console.log(`Canvas 前綴：${canvasPrefix ? `${canvasPrefix}/` : "(無)"}（${prefixSource}）`);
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
