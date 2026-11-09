import { mkdir, writeFile } from "node:fs/promises";
import type { Page } from "@playwright/test";

// Visible copy only: no DOM serialization, scripts, input values or browser storage.
// The opt-in caller is restricted to this project's marked synthetic identities.
export async function captureCopy(page: Page, directory: string, name: string) {
  const copy = await page.locator(".aw-scope").allInnerTexts();
  await mkdir(`${directory}/copy`, { recursive: true });
  await writeFile(`${directory}/copy/${name}.txt`, copy.join("\n\n"));
}
