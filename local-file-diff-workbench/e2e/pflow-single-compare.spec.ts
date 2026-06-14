import { expect, test } from "@playwright/test";

test("PFLOW-001 single compare to report", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "本地文件差异工作台" })).toBeVisible();
  await page.getByRole("button", { name: "开始对比" }).click();

  await expect(page.getByRole("button", { name: "报告" })).toBeVisible();
  await expect(page.locator(".stat-pill.added")).toContainText("新增");
  await page.getByRole("button", { name: "编辑任务名称" }).click();
  await page.getByLabel("任务名称").fill("科技感对比任务");
  await page.getByRole("button", { name: "保存名称" }).click();
  await expect(page.getByRole("heading", { name: "科技感对比任务" })).toBeVisible();

  await page.getByRole("button", { name: "Diff" }).click();
  await expect(page.locator(".git-diff-view")).toBeVisible();
  await expect(page.locator(".git-diff-row.added")).toHaveCount(1);
  await expect(page.locator(".git-diff-row.modified")).toHaveCount(1);

  await page.getByRole("button", { name: "报告" }).click();
  await expect(page.getByRole("heading", { name: "报告面板" })).toBeVisible();
  await expect(page.getByText("Diff Report")).toBeVisible();
});
