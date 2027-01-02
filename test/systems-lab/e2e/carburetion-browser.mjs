// Shared setup for the Systems Lab 003 browser scripts: arguments, local preview server and Chrome.
//
// Arguments are positional and all optional: [outDir] [playwright-core dir] [chrome.exe]
//   outDir          default review-artifacts/sl003/browser
//   playwright-core or PLAYWRIGHT_CORE; default: the installed 'playwright-core' package, if resolvable
//   chrome.exe      or CHROME_PATH; default: the standard Google Chrome location on Windows
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPreviewServer } from '../../../review-artifacts/sl003/serve.mjs';

const DEFAULT_OUT = fileURLToPath(new URL('../../../review-artifacts/sl003/browser/', import.meta.url));
const DEFAULT_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export async function startBrowser(argv = process.argv.slice(2)) {
  const [outArg, pwArg, chromeArg] = argv;
  const outDir = path.resolve(outArg || DEFAULT_OUT);
  const pwDir = pwArg || process.env.PLAYWRIGHT_CORE;
  const chrome = chromeArg || process.env.CHROME_PATH || DEFAULT_CHROME;
  if (!fs.existsSync(chrome)) throw new Error(`Chrome not found at ${chrome}: pass its path as the third argument or set CHROME_PATH`);
  let playwright;
  try {
    playwright = await import(pwDir ? pathToFileURL(path.resolve(pwDir, 'index.mjs')).href : 'playwright-core');
  } catch (e) {
    throw new Error(`playwright-core not loaded: pass its folder as the second argument or set PLAYWRIGHT_CORE (${e.message})`);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const server = createPreviewServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await playwright.chromium.launch({ executablePath: chrome, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  return {
    browser,
    outDir,
    url: `http://127.0.0.1:${server.address().port}/systems-lab/carburetion`,
    async close() { await browser.close(); server.close(); },
  };
}
