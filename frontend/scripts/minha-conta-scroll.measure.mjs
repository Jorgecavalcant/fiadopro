/**
 * Medidas em texto (Playwright) — Minha Conta PF/PJ em 390x844.
 * Rola até o fim e confirma que o botão Salvar fica visível e clicável.
 *
 * Uso (devDependency opcional):
 *   cd frontend && pnpm add -D playwright && pnpm exec playwright install chromium
 *   pnpm exec node scripts/minha-conta-scroll.measure.mjs
 */
import { chromium } from 'playwright';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = [
  readFileSync(join(root, 'src/components/ui/ui.css'), 'utf8'),
  readFileSync(join(root, 'src/components/ui/registration.css'), 'utf8'),
  readFileSync(join(root, 'src/components/minha-conta.css'), 'utf8'),
].join('\n');

function cachedChrome() {
  if (process.env.PLAYWRIGHT_CHROME) return process.env.PLAYWRIGHT_CHROME;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  if (!existsSync(cache)) return undefined;
  const dirs = readdirSync(cache).filter((name) => name.startsWith('chromium-')).sort().reverse();
  for (const dir of dirs) {
    const candidate = join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

function cards(kind, count) {
  return Array.from({ length: count }, (_, i) =>
    `<section class="fp-registration-card"><h2>${kind} bloco ${i + 1}</h2><p>Conteúdo de teste para forçar rolagem no celular.</p></section>`).join('');
}

function pageHtml(kind) {
  const tall = cards(kind, kind === 'PJ' ? 18 : 12);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
:root { --fp-tabbar-height: 66px; --fp-page-gutter: 16px; --fp-canvas:#f5f7fa; --fp-ink:#172033; --fp-paper:#fff; --fp-brand:#172c52; --fp-brand-soft:#e8eef8; --fp-brand-pressed:#0f1c36; --fp-divider:#e4e8ee; --fp-field-outline:#c9d0da; --fp-control-radius:10px; --fp-panel-radius:14px; --fp-nav-surface:#fff; --fp-shadow-nav:0 -4px 18px #10203b14; --fp-roboto:system-ui,sans-serif; --fp-copy-muted:#64748b; --fp-control-surface:#f5f7fa; --fp-action-debt:#bd3b32; --fp-action-paid:#23764b; --sidebar-width:240px; }
html,body{margin:0;height:100%;}
${css}
</style></head><body>
<div class="fp-shell fp-shell--registration" style="display:flex;flex-direction:column;height:100dvh;">
  <div class="fp-main" style="flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;">
    <main class="fp-registration-main">
      <div class="fp-content">
        <div class="fp-registration fp-account" aria-labelledby="account-title">
          <form class="fp-registration-form" onsubmit="return false">
            <div class="fp-registration-scroll">
              <div class="fp-registration-heading"><h1 id="account-title">Minha conta</h1><p>${kind}</p></div>
              <div class="fp-registration-width fp-registration-stack">${tall}
                <section class="fp-registration-card" id="tail"><h2>Área de risco</h2><p>Conteúdo final</p></section>
              </div>
            </div>
            <div class="fp-registration-dock">
              <button type="submit" class="fp-btn fp-btn-primary" id="save">Salvar alterações</button>
            </div>
          </form>
        </div>
      </div>
    </main>
  </div>
</div>
</body></html>`;
}

async function measure(kind) {
  const executablePath = cachedChrome();
  const browser = await chromium.launch(executablePath ? { executablePath } : undefined);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent(pageHtml(kind), { waitUntil: 'load' });
  const scroll = page.locator('.fp-registration-scroll');
  await scroll.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const save = page.locator('#save');
  const box = await save.boundingBox();
  const clickable = await save.isEnabled() && await save.isVisible();
  const inViewport = !!box && box.y >= 0 && box.y + box.height <= 844 && box.x >= 0;
  const canClick = await save.click({ trial: true }).then(() => true).catch(() => false);
  const metrics = {
    kind,
    viewport: '390x844',
    saveBox: box,
    visible: await save.isVisible(),
    enabled: await save.isEnabled(),
    inViewport,
    clickable: clickable && canClick,
    scrollTop: await scroll.evaluate((el) => el.scrollTop),
    scrollHeight: await scroll.evaluate((el) => el.scrollHeight),
    clientHeight: await scroll.evaluate((el) => el.clientHeight),
  };
  await browser.close();
  return metrics;
}

const results = [];
for (const kind of ['PF', 'PJ']) results.push(await measure(kind));
for (const row of results) {
  console.log(JSON.stringify(row));
  if (!row.inViewport || !row.clickable) {
    console.error(`FALHA ${row.kind}: Salvar fora do viewport ou não clicável`);
    process.exitCode = 1;
  }
}
if (!process.exitCode) console.log('OK: Salvar alcançável e clicável em PF e PJ (390x844)');
