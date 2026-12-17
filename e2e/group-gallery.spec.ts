import { expect, test } from "@playwright/test";
import { login, seedAccounts } from "./helpers/auth";

// 1x1 PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("member uploads, sees and deletes a gallery photo; non-member has no access", async ({ page, browser }, testInfo) => {
  // The projects run in parallel against one database; only one may change this gallery.
  test.skip(testInfo.project.name !== "desktop-chromium");
  await login(page, seedAccounts.paid);
  await page.goto("/groups");
  await page.getByRole("link", { name: "Open Orbit Founders Circle" }).click();
  await page.getByRole("tab", { name: "Gallery" }).click();

  const photos = page.getByRole("img", { name: "Grup galerisi fotoğrafı" });
  await expect(page.getByText("Henüz fotoğraf yok")).toBeVisible();
  const input = page.getByLabel("Fotoğraf yükle");

  // Declared as PNG but the content is not an image: the server must reject it.
  await input.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(page.getByRole("alert")).toContainText("Yalnızca JPEG, PNG veya WebP");

  await input.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
  await expect(photos).toHaveCount(1);
  // The image really decoded in the browser, not just an <img> tag.
  await expect.poll(() => photos.first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

  const outsider = await browser.newContext();
  const outsiderPage = await outsider.newPage();
  await login(outsiderPage, seedAccounts.moderator);
  await outsiderPage.goto(page.url());
  await outsiderPage.getByRole("tab", { name: "Gallery" }).click();
  await expect(outsiderPage.getByText("Galeriye erişim yok")).toBeVisible();
  await outsider.close();

  await page.getByRole("button", { name: "Fotoğrafı sil" }).click();
  await expect(page.getByText("Henüz fotoğraf yok")).toBeVisible();
});
