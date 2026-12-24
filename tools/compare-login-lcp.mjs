import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

export function origins(ports) {
  if (
    ports.length !== 2 ||
    new Set(ports).size !== 2 ||
    ports.some((p) => !/^[1-9]\d{0,4}$/.test(p) || Number(p) > 65535)
  ) {
    throw Error("変更前と変更後の異なるポート番号を指定してください");
  }
  return ports.map((port) => "http://127.0.0.1:" + port);
}

export const order = (index) =>
  index % 2 === 0 ? ["before", "after"] : ["after", "before"];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}

const isPositive = (value) => Number.isFinite(value) && value > 0;
const isValidSample = (sample) =>
  isPositive(sample?.lcp) && isPositive(sample.bytes);

export function summarize(pairs) {
  if (
    !pairs.length ||
    pairs.length % 2 ||
    !pairs.every(
      ({ before, after }) => isValidSample(before) && isValidSample(after),
    )
  ) {
    throw Error("測定値が不足しています");
  }
  const deltas = pairs.map(({ before, after }) => after.lcp - before.lcp);
  const stats = (key) => ({
    lcp: median(pairs.map((pair) => pair[key].lcp)),
    bytes: median(pairs.map((pair) => pair[key].bytes)),
  });
  return {
    before: stats("before"),
    after: stats("after"),
    delta: median(deltas),
    beforeFirst: median(deltas.filter((_, i) => i % 2 === 0)),
    afterFirst: median(deltas.filter((_, i) => i % 2 === 1)),
    slower: deltas.filter((d) => d > 0).length,
    faster: deltas.filter((d) => d < 0).length,
  };
}

async function measure(browser, origin, home) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: 200000,
      uploadThroughput: 93750,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(
      ({ origin, home }) => {
        if (location.origin !== origin) return;
        if (home)
          localStorage.setItem(
            "local-dev-auth-user",
            JSON.stringify({
              uid: "local-anonymous",
              email: null,
              isAnonymous: true,
            }),
          );
        new PerformanceObserver((list) => {
          window.measuredLcp = list.getEntries().at(-1).startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
      },
      { origin, home },
    );
    const response = await page.goto(origin);
    if (!response?.ok() || new URL(page.url()).origin !== origin)
      throw Error("対象ページを取得できません");
    await page
      .getByRole("button", {
        name: home ? "ルーティンを追加" : "匿名でログイン",
        exact: true,
      })
      .waitFor({ timeout: 15000 });
    await page.waitForTimeout(1200);
    return await page.evaluate(() => {
      const lcp = window.measuredLcp;
      const js = performance
        .getEntriesByType("resource")
        .filter(
          (e) => new URL(e.name).pathname.endsWith(".js") && e.startTime < lcp,
        );
      return { lcp, bytes: js.reduce((sum, e) => sum + e.transferSize, 0) };
    });
  } finally {
    await page.close();
  }
}

export async function measureScreen(screen, measureOne, reportPair) {
  const count = screen === "login" ? 12 : 6;
  const pairs = [];
  for (let i = 0; i < count; i++) {
    const pair = {};
    for (const key of order(i)) {
      pair[key] = await measureOne(key);
    }
    pairs.push(pair);
    reportPair(pair);
  }
  return pairs;
}

async function main() {
  const [before, after] = origins(process.argv.slice(2));
  const urls = { before, after };
  const browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
  try {
    for (const screen of ["login", "home"]) {
      const pairs = await measureScreen(
        screen,
        (key) => measure(browser, urls[key], screen === "home"),
        (pair) => console.log(JSON.stringify({ screen, pair })),
      );
      console.log(JSON.stringify({ screen, summary: summarize(pairs) }));
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
