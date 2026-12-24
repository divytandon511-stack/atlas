import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true);
  await page.goto(pathToFileURL("Atlas.html").href);
  await expect(page.locator(".node")).toHaveCount(8);
});
test("navigate source and reverse impact offline", async ({ page }) => {
  await page.locator('.node[aria-label="Inspect core/parser.ts"]').click();
  await page.getByText("Analyze impact").click();
  await expect(page.locator("article")).toContainText("4 files");
  await page.locator("article .row").first().click();
  await page.locator(".dep .ln").first().click();
  await expect(page.locator(".marked")).toContainText("parser");
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Find a file or symbol…").fill("resolvePath");
  await page.keyboard.press("Enter");
  await expect(page.locator(".marked")).toContainText("resolvePath");
});
test("local input, route trace, schema, report and map export", async ({
  page,
}, info) => {
  const dir = info.outputPath("inventory");
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "service.ts"),
    "export function create(){return 1}",
  );
  await writeFile(
    join(dir, "app.ts"),
    "import {create} from './service';app.post('/items',create)",
  );
  await writeFile(join(dir, "db.prisma"), "model Item {\nid Int @id\n}");
  await page.locator("header input").setInputFiles(dir);
  await expect(page.locator(".node")).toHaveCount(2);
  for (const label of ["Download SVG", "Export dependency report"]) {
    const pending = page.waitForEvent("download");
    await page.getByLabel(label).click();
    expect(await (await pending).failure()).toBeNull();
  }
  await page.getByRole("button", { name: "API routes", exact: true }).click();
  await page.locator(".resolved").click();
  await expect(page.locator(".marked")).toContainText("function create");
  await page.getByText("Data models").click();
  await expect(page.locator("article")).toContainText("Item");
});
test("mobile explorer and inspector", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByLabel("Toggle explorer").click();
  await page.locator(".leaf").filter({ hasText: "graph.ts" }).click();
  await expect(page.locator(".identity")).toContainText("graph.ts");
  await page.getByLabel("Close inspector").click();
  await expect(page.locator(".node")).toHaveCount(8);
});
test("Dispatch example traces calls through the service layer", async ({
  page,
}) => {
  await page.getByLabel("Choose example").click();
  await page.getByRole("button", { name: /Dispatch API/ }).click();
  await expect(page.locator(".node")).toHaveCount(5);
  await page.getByRole("button", { name: "API routes", exact: true }).click();
  await expect(page.locator("article")).toContainText("db.shipment.create");
  await page.getByText("Data models").click();
  await expect(page.locator("article")).toContainText("Event[]");
});
