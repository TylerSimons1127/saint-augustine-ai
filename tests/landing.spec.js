const { test, expect } = require("@playwright/test");

test("landing composition and navigation at phone, tablet and desktop widths", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.goto("/landing.html");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [320, 568],
    [360, 800],
    [375, 667],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1080],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const fit = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        box(".brand").right <= box(".open").left &&
        box("header").bottom < box(".lead").top &&
        box(".actions").bottom < box(".edge").top &&
        box(".open").right <= innerWidth
      );
    });
    expect(fit, String(width)).toBe(true);
  }
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.locator("nav")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("nav")).toBeHidden();
  await page.getByLabel("Pause motion").click();
  await expect(page.getByLabel("Resume motion")).toBeVisible();
  await page.getByLabel("Resume motion").click();
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const i of [0, 1, 2, 3, 1, 0]) {
    await page
      .locator("article")
      .nth(i)
      .evaluate((a) =>
        a.scrollIntoView({ block: "center", behavior: "instant" }),
      );
    await expect(page.locator(".stage img").nth(i)).toHaveClass("selected");
  }
  await page.locator("#about").scrollIntoViewIfNeeded();
  await page.evaluate(() =>
    Promise.all(
      [...document.images].map((img) => {
        img.loading = "eager";
        return img.decode();
      }),
    ),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.images].every((img) => img.naturalWidth > 0),
      ),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test("examples, disclosures, request simulation and app links work with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/landing.html");
  await expect(page.locator("#motion")).toBeHidden();
  const answers = new Set();
  for (let i = 0; i < 3; i++) {
    await page.selectOption("select", { index: i });
    for (const button of await page.locator(".modes button").all()) {
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      answers.add(await page.locator("#answer").textContent());
    }
  }
  expect(answers.size).toBe(9);
  for (const item of await page.locator("details").all()) {
    await item.locator("summary").click();
    await expect(item.locator("p")).toBeVisible();
  }
  await page.click("#trace");
  await expect(page.locator("#status")).toContainText("Simulation complete");
  await expect(page.locator('a[href="/"]')).toHaveCount(4);
  await page.locator(".lead .cta").click();
  await expect(page.locator("#page-chat")).toBeAttached();
});
