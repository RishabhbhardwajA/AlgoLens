import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright-core";

test("homepage entry and preloads stay under the compressed JavaScript budget", async () => {
  const assets = new URL("../dist/", import.meta.url);
  const html = await readFile(new URL("index.html", assets), "utf8");
  const files = new Set(Array.from(html.matchAll(/(?:src|href)="\/(assets\/[^" ]+\.js)"/g), (match) => match[1]));
  assert.ok(files.size > 0);
  assert.ok([...files].every((path) => !/(?:registry|Visualizer|editor\.api)-/.test(path)));
  const sizes = await Promise.all([...files].map(async (path) => gzipSync(await readFile(new URL(path, assets))).length));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  assert.ok(total <= 175_000, `Homepage JavaScript is ${total} bytes gzip. Budget is 175,000 bytes.`);
});

test("AlgoScope browser smoke against the production bundle and an isolated database", { timeout: 120000 }, async () => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    TEST_DATABASE_URL: "",
    JWT_SECRET: "local-browser-smoke-test-key-not-for-deployment",
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
    GEMINI_ENABLED: "false",
    CLIENT_URL: "http://localhost:5173",
    PUBLIC_APP_URL: "",
  });
  const { default: app } = await import("../../backend/src/app.js");
  const { ensureDatabaseReady, closeDatabase } = await import("../../backend/src/db/connection.js");
  const { emailService } = await import("../../backend/src/services/emailService.js");
  await ensureDatabaseReady();

  const server = createServer(app).listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const browser = await chromium.launch({
      channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.route("**/*", (route) => {
        return route.request().url().startsWith(origin + "/") ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      const timeout = 15000;

      await page.goto(origin);
      await page.getByRole("link", { name: /AlgoScope Home/ }).first().waitFor();
      assert.match(await page.title(), /AlgoScope/);

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(origin + "/explore");
      await page.getByLabel("Search algorithms").fill("Binary Search");
      await page.waitForURL((url) => url.searchParams.get("q") === "Binary Search", { timeout });
      await page.locator('a[href="/visualizer/binary-search"]').first().waitFor({ timeout });
      assert.equal(await page.locator('a[href="/visualizer/factorial"]').count(), 0);

      await page.getByLabel("Search algorithms").fill("");
      await page.getByLabel("Topic", { exact: true }).selectOption("Heap");
      await page.getByLabel("Sort", { exact: true }).selectOption("alphabetical");
      await page.locator('a[href="/visualizer/heap-insertion"]').first().waitFor({ timeout });
      assert.equal(await page.locator('a[href="/visualizer/house-robber"]').count(), 0);

      await page.goto(origin + "/visualizer/house-robber");
      const reference = page.waitForResponse((response) => /\/assets\/dpOneDimensional-[\w-]+\.js$/.test(new URL(response.url()).pathname), { timeout });
      await page.getByRole("button", { name: "TypeScript", exact: true }).click();
      assert.equal((await reference).status(), 200);
      await page.getByText("Read Only", { exact: true }).waitFor({ timeout });
      await page.getByRole("button", { name: "Pseudocode", exact: true }).click();
      const input = page.getByLabel("Algorithm input JSON");
      await input.fill("[1,2,3,1]");
      await page.getByRole("button", { name: "Run Algorithm" }).click();
      const scrubber = page.getByRole("slider", { name: "Execution step scrubber" });
      await scrubber.press("End");
      const lastStep = Number(await scrubber.getAttribute("aria-valuemax"));
      assert.equal(await scrubber.getAttribute("aria-valuenow"), String(lastStep));
      await page.locator("td[data-state=active]").waitFor({ timeout });
      assert.match(await page.locator("td[data-state=active]").textContent() ?? "", /4/);
      await scrubber.press("ArrowLeft");
      assert.equal(await scrubber.getAttribute("aria-valuenow"), String(lastStep - 1));
      await input.fill("[1,");
      await page.getByText("Run the algorithm to see its execution states.").waitFor({ timeout });
      assert.equal(await page.locator("td[data-state=active]").count(), 0);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + "/visualizer/bellman-ford");
      await page.getByRole("button", { name: "Run Algorithm" }).click();
      await page.getByRole("img", { name: /Directed graph with \d+ vertices/ }).waitFor({ timeout });
      const graphView = page.getByLabel("Graph table view");
      await graphView.selectOption("matrix");
      await page.getByRole("table", { name: "Adjacency matrix" }).waitFor({ timeout });
      await graphView.selectOption("list");
      await page.getByRole("table", { name: "Adjacency list" }).waitFor({ timeout });
      await page.setViewportSize({ width: 1440, height: 900 });

      await page.goto(origin + "/visualizer/avl-insertion");
      await page.getByRole("button", { name: "Run Algorithm" }).click();
      await page.getByRole("slider", { name: "Execution step scrubber" }).press("End");
      const nodes = page.locator(".react-flow__node");
      const rootKey = nodes.getByText("20", { exact: true });
      const oldRootKey = nodes.getByText("30", { exact: true });
      await rootKey.waitFor({ timeout });
      await oldRootKey.waitFor({ timeout });
      assert.ok((await rootKey.boundingBox())!.y < (await oldRootKey.boundingBox())!.y);
      await page.getByText("Returns 20,10,30", { exact: true }).waitFor({ timeout });

      await page.goto(origin + "/builder");
      for (const [algorithm, explanation, visited] of [
        ["BFS", /Visited all 6 reachable nodes/, ["A", "B", "C", "D", "E", "F"]],
        ["DFS", /DFS completed/, ["A", "B", "D", "F", "E", "C"]],
        ["Dijkstra", /total distance 9/, null],
      ] as const) {
        await page.getByRole("button", { name: new RegExp(`^${algorithm}$`, "i") }).click();
        await page.getByRole("button", { name: new RegExp(`^Run ${algorithm}$`, "i") }).click();
        await page.getByRole("slider", { name: "Graph playback step" }).press("End");
        await page.getByText(explanation).waitFor({ timeout });
        if (visited) {
          const tags = page.getByText("Visited Nodes:", { exact: true }).locator("..").locator("div > span");
          assert.deepEqual(await tags.allTextContents(), visited);
        } else {
          await page.getByText("A → C → E → F", { exact: true }).waitFor({ timeout });
        }
      }

      await page.goto(origin + "/race");
      const back = page.getByRole("button", { name: "Step Back" });
      assert.equal(await back.isDisabled(), true);
      await page.getByRole("button", { name: "Step Forward" }).click();
      assert.equal(await back.isEnabled(), true);

      await page.goto(origin + "/visualizer/bfs-graph");
      await page.locator(".monaco-editor").first().waitFor({ timeout });
      await page.getByRole("button", { name: "Run Algorithm" }).click();
      await page.getByRole("slider", { name: "Execution step scrubber" }).waitFor({ timeout });

      await page.goto(origin + "/playground");
      await page.locator("textarea").first().fill("return 42;");
      await page.getByRole("button", { name: "Run Code" }).click();
      await page.getByText(/Return value: 42/).waitFor({ timeout });

      await page.goto(origin + "/profile");
      await page.waitForURL("**/login", { timeout });
      await page.goto(origin + "/register");
      const email = "browser-smoke@example.test";
      const password = "BrowserSmoke123!";
      await page.getByLabel("Full Name").fill("Browser Smoke");
      await page.getByLabel("Email Address").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByLabel("Confirm Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Continue & Verify Email" }).click();
      await page.getByLabel("Verification digit 1", { exact: true }).waitFor({ timeout });
      const otp = emailService.getLastTestOtp(email);
      assert.ok(otp);
      const verified = page.waitForResponse((response) => response.url().endsWith("/api/auth/verify-otp"));
      for (const [index, digit] of [...otp].entries()) {
        await page.getByLabel(`Verification digit ${index + 1}`, { exact: true }).fill(digit);
      }
      await page.locator("form").getByRole("button", { name: /Verify/ }).click();
      assert.equal((await verified).status(), 201);

      await page.goto(origin + "/profile");
      await page.getByText("Browser Smoke", { exact: true }).first().waitFor({ timeout });
      assert.equal((await context.request.get(origin + "/api/auth/me")).status(), 200);
      assert.equal((await context.request.post(origin + "/api/auth/logout")).status(), 200);
      await page.reload();
      await page.waitForURL("**/login", { timeout });
      await page.getByLabel("Email Address").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.locator("form").getByRole("button", { name: "Sign In" }).click();
      await page.waitForURL("**/profile", { timeout });
      const missing = await page.goto(origin + "/missing-browser-smoke-route");
      assert.equal(missing?.status(), 404);
      await page.getByRole("heading", { name: "404" }).waitFor({ timeout });
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
    server.closeAllConnections();
    await closeDatabase();
  }
});
