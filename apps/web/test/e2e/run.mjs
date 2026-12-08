// ============================================================================
//  Teste end-to-end + benchmark (npm run test:e2e)
//  1) build de produção já feito pelo script npm; aqui arranca o "vite preview"
//  2) abre o Chrome/Edge do sistema (playwright-core não descarrega browsers)
//  3) GPU: arranque sem erros, destinos → cartão (Enter) → passaporte N/N, Q, órbita livre, fps
//  4) SwiftShader (render por CPU = pior caso): a qualidade automática tem de descer; fps
//  5) relatório em docs/perf/e2e-report.json; código de saída ≠ 0 se alguma verificação falhar
// ============================================================================
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '../..');
const root = path.resolve(web, '../..');
const PORT = 4180, URL = `http://localhost:${PORT}/`;
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`${ok ? '✔' : '✖'} ${name}${extra ? ` (${extra})` : ''}`); };

// --- servidor de pré-visualização do build ---
const vite = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: web, stdio: 'pipe' });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('vite preview não arrancou')), 20000);
  vite.stdout.on('data', (d) => { if (String(d).includes(String(PORT))) { clearTimeout(t); res(); } });
});

async function launch(args) {
  for (const channel of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel, headless: true, args }); } catch { /* tenta o próximo */ }
  }
  return null;
}
const fpsOver = (p, ms) => p.evaluate((ms) => new Promise((res) => { let n = 0; const t0 = performance.now();
  function f(t) { n++; if (t - t0 < ms) requestAnimationFrame(f); else res(n / ((t - t0) / 1000)); } requestAnimationFrame(f); }), ms);
const bootDone = (p) => p.waitForFunction(() => document.getElementById('boot').classList.contains('done'), null, { timeout: 60000 });

const report = { date: new Date().toISOString(), runs: {} };
try {
  // ---------------- GPU ----------------
  const b = await launch(['--enable-gpu', '--ignore-gpu-blocklist']);
  if (!b) { console.log('⚠ Chrome/Edge não encontrado: teste e2e ignorado.'); process.exitCode = 0; }
  else {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    // o preview não tem a API (/api/zones → 404): o site usa o JSON de fallback, é o comportamento esperado
    p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    // arranque "a sério" (sem autostart): passos → cartaz de entrada sobre a órbita → uma tecla começa a condução
    await p.goto(URL + '?autostart=0');
    await p.waitForSelector('#intro.start', { timeout: 60000 });
    const steps = await p.$eval('#bootlog', (e) => (e.textContent.match(/✓/g) || []).length);
    const orbitAtStart = await p.$eval('#orbitBtn', (e) => e.classList.contains('active'));
    await p.waitForTimeout(800);
    await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
    const entered = await p.evaluate(() => window.__started === true && document.getElementById('intro').classList.contains('hidden') &&
      !document.getElementById('orbitBtn').classList.contains('active'));
    check('arranque: passos concluídos → cartaz em órbita → tecla começa a condução', steps >= 7 && orbitAtStart && entered, `${steps} passos`);
    await p.goto(URL);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await bootDone(p);
    const perf = await p.evaluate(() => window.__perf);
    check('arranque completo', !!perf, `${perf?.bootMs.toFixed(0)} ms`);
    await p.waitForTimeout(2000);
    const renderer = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; });
    const navTxt = await p.$eval('#nav', (e) => (e.classList.contains('hidden') ? '' : e.textContent));
    check('GPS mostra o próximo destino por visitar', /next stop/i.test(navTxt), navTxt.trim());
    const fps = await fpsOver(p, 4000);
    check('fps em qualidade alta ≥ 30', fps >= 30, `${fps.toFixed(1)} fps`);
    // volta ao mundo: uma tecla por destino (1..N), ~4.3 s cada (abrir portal, salto, chegar, ficar 0.8 s)
    const N = await p.$$eval('#passport .slot', (els) => els.length);   // nº de destinos (espaços no passaporte)
    // em cada destino: faixa "Enter · ver projeto" → Enter abre o cartão (e carimba) → Esc fecha
    let cards = 0, energyGit = false;
    for (let k = 1; k <= N; k++) {
      await p.keyboard.press(`Digit${k}`); await p.waitForTimeout(3500);
      const tip = await p.$eval('#card', (e) => !e.classList.contains('hidden') && e.textContent.includes('Enter'));
      await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      const open = await p.$eval('#project', (e) => !e.classList.contains('hidden'));
      if (tip && open) cards++;
      if ((await p.textContent('#projectTitle')).includes('Energy')) energyGit = await p.$$eval('#project .actions a', (as) => as.some((a) => a.href.includes('github.com')));
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    }
    check(`cartão do projeto abre com Enter nos ${N} destinos`, cards === N, `${cards}/${N}`);
    check('cartão mostra o botão do GitHub quando há repositório (Energy)', energyGit);
    const pass = await p.textContent('#passBtn');
    check(`passaporte ${N}/${N} depois de visitar os ${N} destinos`, pass.includes(`${N}/${N}`), pass.trim());
    await p.waitForTimeout(2600);
    check('ecrã "volta ao mundo completa" visível', await p.$eval('#tourDone', (e) => !e.classList.contains('hidden')));
    await p.keyboard.press('Escape');
    await p.keyboard.press('KeyI'); await p.waitForTimeout(500);
    const aboutOk = await p.$eval('#intro', (e) => e.classList.contains('about') && e.textContent.includes('Gonçalves') && e.querySelectorAll('.links a').length >= 4);
    await p.keyboard.press('Escape'); await p.waitForTimeout(1100);
    check('I abre "sobre mim" (nome, bio, links) e Esc fecha', aboutOk && await p.$eval('#intro', (e) => e.classList.contains('hidden')));
    await p.keyboard.press('KeyQ'); await p.waitForTimeout(700);
    check('Q muda para qualidade baixa ("quality low")', (await p.textContent('#stats')).includes('quality low'));
    await p.click('#orbitBtn'); await p.waitForTimeout(300);
    check('botão órbita livre ativa o modo', await p.$eval('#orbitBtn', (e) => e.classList.contains('active')));
    check('sem erros na consola', errors.length === 0, errors.slice(0, 3).join(' | '));
    report.runs.gpu = { renderer, fps: +fps.toFixed(1), perf };
    await b.close();

    // ---------------- SwiftShader (pior caso) ----------------
    const s = await launch(['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
    const q = await s.newPage({ viewport: { width: 1280, height: 720 } });
    const changes = [];
    q.on('console', (m) => { if (m.text().startsWith('[qualidade]')) changes.push(m.text()); });
    await q.goto(URL);
    await bootDone(q);
    await q.waitForTimeout(15000);   // aquecimento + janelas da qualidade automática
    const sfps = await fpsOver(q, 5000);
    const st = (await q.textContent('#stats')).split('\n')[0];
    check('SwiftShader: qualidade automática desceu', changes.length > 0, changes.join(' · '));
    check('SwiftShader: fps ≥ 12 depois do ajuste', sfps >= 12, `${sfps.toFixed(1)} fps · ${st.replace(/^.*?· /, '')}`);
    report.runs.swiftshader = { fps: +sfps.toFixed(1), changes, stats: st };
    await s.close();
  }
} catch (e) {
  check('execução sem exceções', false, e.message);
} finally {
  vite.kill();
  report.results = results;
  fs.writeFileSync(path.join(root, 'docs/perf/e2e-report.json'), JSON.stringify(report, null, 2) + '\n');
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} verificações OK · relatório em docs/perf/e2e-report.json`);
  if (failed) process.exitCode = 1;
}
