import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";

async function dropUploadedFile(page: Page, fileName: string, placeholder: string) {
  const chip = page.locator(".file-chip", { hasText: fileName });
  const target = page.getByPlaceholder(placeholder);
  const fileId = await chip.getAttribute("data-file-id");
  if (!fileId) {
    throw new Error(`Missing file id for ${fileName}`);
  }

  const dataTransfer = await page.evaluateHandle((id) => {
    const transfer = new DataTransfer();
    transfer.setData("application/x-file-id", id);
    transfer.setData("text/plain", id);
    return transfer;
  }, fileId);

  await target.dispatchEvent("dragover", { dataTransfer });
  await target.dispatchEvent("drop", { dataTransfer });
  await dataTransfer.dispose();
}

test("PFLOW-001 single compare to report", async ({ page }, testInfo) => {
  const leftPath = testInfo.outputPath("old.txt");
  const rightPath = testInfo.outputPath("new.txt");
  writeFileSync(leftPath, "alpha\nbeta\ngamma", "utf8");
  writeFileSync(rightPath, "alpha\nbeta changed\ngamma\ndelta", "utf8");

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "本地文件差异工作台" })).toBeVisible();
  await expect(page.getByText("文本类型")).toBeVisible();
  await expect(page.getByText("压缩包类型")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles([leftPath, rightPath]);
  await expect(page.getByText("old.txt")).toBeVisible();
  await expect(page.getByText("new.txt")).toBeVisible();

  await dropUploadedFile(page, "old.txt", "粘贴左侧文本");
  await expect(page.getByPlaceholder("粘贴左侧文本")).toHaveValue("alpha\nbeta\ngamma");
  await page.getByRole("button", { name: "清除已选文件" }).click();
  await expect(page.getByPlaceholder("粘贴左侧文本")).toHaveValue("");
  await dropUploadedFile(page, "old.txt", "粘贴左侧文本");
  await dropUploadedFile(page, "new.txt", "粘贴右侧文本");
  await page.getByRole("button", { name: "开始对比" }).click();

  await expect(page.getByRole("button", { name: "报告" })).toBeVisible();
  await expect(page.locator(".stat-pill.added")).toContainText("新增");
  await expect(page.getByRole("button", { name: "编辑任务名称" })).toHaveCount(0);

  await page.getByRole("button", { name: "Diff" }).click();
  await expect(page.locator(".git-diff-view")).toBeVisible();
  await expect(page.locator(".git-diff-row.added")).toHaveCount(1);
  await expect(page.locator(".git-diff-row.modified")).toHaveCount(1);

  await page.getByRole("button", { name: "报告" }).click();
  await expect(page.getByRole("heading", { name: "报告面板" })).toBeVisible();
  await expect(page.getByText("Diff Report")).toBeVisible();
});
