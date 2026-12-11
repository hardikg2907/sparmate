import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";

// CHROME_PATH overrides the usual install path for the platform.
export const CHROME_PATH =
  process.env.CHROME_PATH ??
  {
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    linux: "/usr/bin/google-chrome",
    win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  }[process.platform];

/** Exits with a hint when Chrome is missing. Call it before starting a server, so nothing is left running. */
export function requireChrome() {
  if (!CHROME_PATH || !existsSync(CHROME_PATH)) {
    console.error(`Google Chrome was not found at ${CHROME_PATH ?? "(no default for this platform)"}. Install it, or set CHROME_PATH.`);
    process.exit(1);
  }
}

export function launchChrome(args = []) {
  return puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--no-first-run", "--no-default-browser-check", ...args],
    // A machine whose browser policy forces extensions on can kill Chrome when it starts with this flag.
    // The temporary profile has no extensions of its own, so keeping them enabled changes nothing elsewhere.
    ignoreDefaultArgs: ["--disable-extensions"],
  });
}
