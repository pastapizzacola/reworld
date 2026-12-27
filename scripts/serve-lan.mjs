// LAN static server for testing RE:WORLD on phones & tablets over the same Wi-Fi
// Serves dist/ bound to 0.0.0.0 and prints active IPv4 LAN URLs.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, resolve } from "node:path";

const DIST = resolve("dist");
const args = process.argv.slice(2);
const selfTest = args.includes("--self-test");
const portFlagIdx = args.indexOf("--port");
const startPort =
  portFlagIdx >= 0 && args[portFlagIdx + 1]
    ? Number(args[portFlagIdx + 1])
    : Number(process.env.PORT || 3000);

if (!existsSync(join(DIST, "index.html"))) {
  console.error("找不到 dist/index.html，請先執行 npm run build。");
  process.exit(1);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

function getLanAddresses() {
  const out = [];
  const nets = networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    for (const addr of addrs || []) {
      if (addr.family === "IPv4" && !addr.internal) {
        out.push({ name, address: addr.address });
      }
    }
  }
  return out;
}

const server = createServer((req, res) => {
  const rawPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const cleanRel = rawPath === "/" ? "index.html" : normalize(rawPath).replace(/^(\.\.[/\\])+/, "").replace(/^[/\\]+/, "");
  let fp = join(DIST, cleanRel);
  if (!fp.startsWith(DIST) || !existsSync(fp) || statSync(fp).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": MIME[extname(fp).toLowerCase()] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  res.end(readFileSync(fp));
});

function listenWithFallback(port, triesLeft = 10) {
  server.once("error", (err) => {
    if (err && err.code === "EADDRINUSE" && triesLeft > 0) {
      listenWithFallback(port + 1, triesLeft - 1);
    } else {
      console.error("啟動伺服器失敗：", err);
      process.exit(1);
    }
  });
  server.listen(port, "0.0.0.0", async () => {
    const addr = server.address();
    const activePort = typeof addr === "object" && addr ? addr.port : port;
    const lan = getLanAddresses();

    console.log("\nRE:WORLD 本機區網試玩伺服器已啟動");
    console.log("──────────────────────────────────");
    console.log(`本機電腦：  http://127.0.0.1:${activePort}/`);
    if (lan.length > 0) {
      for (const item of lan) {
        console.log(`手機/平板： http://${item.address}:${activePort}/  (${item.name})`);
      }
    } else {
      console.log("手機/平板： 未偵測到外部 IPv4 區網介面（請確認已連上 Wi-Fi）");
    }
    console.log("\n使用提示：");
    console.log("1. 確認手機／平板與這台電腦連線至同一個 Wi-Fi。");
    console.log("2. 若無法連線，請在 Windows 防火牆允許 Node.js 私人網路存取。");
    console.log("3. 按 Ctrl+C 停止伺服器。\n");

    if (selfTest) {
      try {
        const res = await fetch(`http://127.0.0.1:${activePort}/`);
        if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
        console.log(`SELF_TEST_OK status=${res.status} port=${activePort} lanCount=${lan.length}`);
        server.close(() => process.exit(0));
      } catch (e) {
        console.error("SELF_TEST_FAIL:", e);
        server.close(() => process.exit(1));
      }
    }
  });
}

listenWithFallback(startPort);
