import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {preview} from '../scripts/preview.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const axePath = process.env.AXE_PATH || require.resolve('axe-core/axe.min.js');
const {routes, aliases} = JSON.parse(readFileSync('design/sitemap.json'));
const catalog = JSON.parse(readFileSync('figures/figure_catalog.json'));
const screens = 'reports/step5/screenshots';
const prefix = '/active-inference-research-landscape/';
const primary = preview({prefix});
const alternative = preview({prefix:'/qa/deeper/alternate/'});
const servers = [primary,alternative];
await Promise.all(servers.map(server => { server.listen(0,'127.0.0.1'); return once(server,'listening'); }));
const base = `http://127.0.0.1:${primary.address().port}${prefix}`;
const alt = `http://127.0.0.1:${alternative.address().port}/qa/deeper/alternate/`;
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,
  args:['--disable-dev-shm-usage']});
const report = {browser:browser.version(), passed:[], layouts:[], a11y:[], screenshots:[]};
const issues = [];
let expectedRequestFailure = false;
mkdirSync(screens,{recursive:true});

const context = await browser.newContext({locale:'ja-JP',acceptDownloads:true});
const page = await context.newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', error => issues.push(error.message));
page.on('requestfailed', request => {
  if (!expectedRequestFailure && request.failure()?.errorText !== 'net::ERR_ABORTED') issues.push(request.url()+' '+request.failure()?.errorText);
});
page.on('response', response => {
  if (response.status() >= 400 && !(response.status()===404 && /unknown-route/.test(response.url()))) {
    issues.push(response.status()+' '+response.url());
  }
});
const mark = name => {
  report.passed.push(name);
  console.log('Pass',name);
};
const visit = async (path='',target=base) => {
  const response = await page.goto(new URL(path,target).href);
  assert.ok(response?.ok(),path);
  await page.locator('main h1').waitFor();
  return response;
};
const widthCheck = async () => {
  const width = await page.evaluate(() => ({actual:document.documentElement.scrollWidth, viewport:document.documentElement.clientWidth}));
  if (width.actual > width.viewport+1) {
    const offenders = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el =>
      !el.closest('.table-scroll,.math-scroll') && el.getBoundingClientRect().right > innerWidth+2)
        .slice(0,20).map(el => [el.tagName,typeof el.className==='string'?el.className:el.id,Math.round(el.getBoundingClientRect().right)]));
    console.log('Overflowing elements',offenders);
  }
  assert.ok(width.actual <= width.viewport+1, `Page overflow ${page.url()} (${width.actual}/${width.viewport})`);
};
const figureCheck = async () => {
  for (const figure of await page.locator('img[src*="/figures/"]').all()) {
    assert.ok(await figure.evaluate(img=>img.complete && img.naturalWidth > 0 && img.alt.trim().length>0),page.url());
  }
};
const screen = async (name, where=page) => {
  await page.evaluate(()=>document.fonts.ready);
  await where.screenshot({path:`${screens}/${name}.png`});
  report.screenshots.push(name+'.png');
};
const lab = async number => {
  await visit(`labs/lab-0${number}/`);
  await page.locator('.lab-form').waitFor();
  await page.locator('.lab-view h3').waitFor();
};
const action = key => page.locator(`[data-action="${key}"]`);
const control = key => page.locator(`.lab-form [name="${key}"]`);
const results = page.locator('.lab-view');
const status = page.locator('.lab-status');
const waitStatus = value => page.waitForFunction(text=>document.querySelector('.lab-status').textContent.includes(text),value);
const num = async (name,value) => control(name).fill(String(value));
const search = () => page.locator('.explorer input[name=q]');
const awaitCount = value => page.waitForFunction(prefix=>document.querySelector('.result-count').textContent.startsWith(prefix),value);
const facet = async (key,value) => {
  const box = page.locator(`input[name="${key}"][value="${value}"]`);
  await box.evaluate(element=>{ element.closest('.filters').open = true; element.closest('.facet').open=true; });
  await box.check();
};

try {
  const shallowResponses = await Promise.all(routes.map(route => fetch(new URL(route.path,base))));
  assert.ok(shallowResponses.every(response=>response.ok));
  await Promise.all(shallowResponses.map(response => response.body?.cancel()));
  mark(`HTTP ${routes.length} canonical routes`);

  // Verify each equation in actual Chromium with fonts and MathML.
  await page.setViewportSize({width:375,height:850});
  for (const route of routes.filter(row=>row.template==='equation-detail')) {
    await visit(route.path);
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.locator('.math-scroll .katex-html').count(),route.path);
    assert.ok(await page.locator('math').count(),route.path);
    assert.equal(await page.locator('.katex-error').count(),0);
    await widthCheck();
  }
  assert.ok(await page.evaluate(()=>[...document.fonts].some(font=>font.family.includes('KaTeX') && font.status==='loaded')));
  mark('38 equation pages rendered with MathML and local fonts');

  await page.setViewportSize({width:1440,height:960});
  await visit();
  const gallery = await context.newPage();
  await gallery.setViewportSize({width:1440,height:960});
  await gallery.setContent(`<!doctype html><html lang="ja"><meta charset="utf-8"><title>図解の表示検証</title>
    <style>body{font:16px system-ui;background:#f6f8f7;color:#172738;margin:24px}
    main{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
    figure{margin:0;background:white;border:1px solid #bac9d0;border-radius:8px;padding:6px}
    img{width:100%}figcaption{padding:4px}h1{font-size:26px}</style>
    <h1>Research Landscape · Step 4の図解</h1><main>${catalog.map(figure=>
      `<figure><img src="${base}assets/figures/${figure.id}.svg" alt="${figure.alt_ja}">
      <figcaption>${figure.id} · ${figure.title_ja}</figcaption></figure>`).join('')}</main></html>`);
  assert.equal(await gallery.locator('img').count(),catalog.length);
  assert.ok(await gallery.locator('img').evaluateAll(images=>images.every(img=>img.complete&&img.naturalWidth>0)));
  await screen('figures-1440',gallery);
  await gallery.close();
  mark('15 figure assets loaded and rendered in Chromium');

  const mainRoutes = ['home','getting-started','landscape','mathematics','ai-robotics','brain-mind','artificial-reasoning',
    'technical-notes','timeline','paper-explorer','labs','evidence-explorer','claim-explorer','critiques','open-questions',
    'beyond-llms','glossary','reading-guide','about','eq-019','ai-p040','ai-e002','ai-c017','lab-03'];
  for (const width of [320,375,768,1024,1440]) {
    await page.setViewportSize({width,height:width<640?860:960});
    for (const id of mainRoutes) {
      await visit(routes.find(row=>row.id===id).path);
      await page.evaluate(()=>document.fonts.ready);
      await widthCheck();
      await figureCheck();
      assert.equal(await page.locator('html').getAttribute('lang'),'ja');
      assert.ok(!(await page.locator('main').innerText()).includes('\ufffd'),page.url());
      report.layouts.push({width,id});
    }
  }
  mark('24 key routes × 5 viewport widths, visible SVG and Japanese UTF-8');

  for (const id of ['home','paper-explorer','eq-019','evidence-explorer','lab-03','landscape','artificial-reasoning']) {
    await visit(routes.find(row=>row.id===id).path);
    await page.evaluate(()=>document.documentElement.style.zoom='2');
    await widthCheck();
  }
  mark('200% CSS zoom × 7 routes, reflow');

  await page.setViewportSize({width:1440,height:960});
  await visit();
  assert.equal(await page.locator('.metrics strong').count(),6);
  await screen('home-1440');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('.skip').evaluate(x=>x===document.activeElement));
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('#main').evaluate(x=>x===document.activeElement));
  for (const path of ['getting-started/30s/','getting-started/5m/','getting-started/30m/']) {
    await page.locator(`a[href$="${path}"]`).first().click();
    assert.ok(page.url().endsWith(path));
    await visit();
  }
  mark('Home metric and learning links, keyboard skip link');

  await visit('papers/');
  await search().waitFor();
  await search().fill('ＡＩ－Ｐ０４０　ＦＲＩＳＴＯＮ');
  await awaitCount('1件');
  assert.equal(await page.locator('[data-entry]:visible').getAttribute('data-entry'),'AI-P040');
  await search().fill('人工的推論');
  await awaitCount('1件');
  await search().fill('artificial reasoning');
  await awaitCount('1件');
  await search().fill('');
  await awaitCount('104件');
  await facet('year','2026');
  assert.equal(new URL(page.url()).searchParams.get('year'),'2026');
  await facet('publication','preprint');
  assert.equal(new URL(page.url()).searchParams.get('publication'),'preprint');
  await page.goBack();
  assert.equal(new URL(page.url()).searchParams.has('publication'),false);
  assert.equal(await page.locator('[name=publication][value=preprint]').isChecked(),false);
  await page.goForward();
  assert.equal(await page.locator('[name=publication][value=preprint]').isChecked(),true);
  await page.locator('.explorer-form button[type=reset]').click();
  await awaitCount('104件');
  await visit('papers/?year=2025&year=2026&publication=preprint&domain=R08&bogus=no');
  await search().waitFor();
  assert.equal(new URL(page.url()).searchParams.has('bogus'),false);
  assert.ok(await page.locator('[data-entry]:visible').count()>0);
  assert.ok(await page.locator('[name=year][value="2025"]').isChecked());
  await page.locator('[name=sort]').selectOption('oldest');
  assert.equal(new URL(page.url()).searchParams.get('sort'),'oldest');
  await page.reload();
  assert.equal(await page.locator('[name=sort]').inputValue(),'oldest');
  await search().fill('zzzz 未登録 9876543');
  await awaitCount('0件');
  assert.ok(await page.locator('.empty-results').isVisible());
  await visit('papers/?q=friston&domain=R08');
  await search().waitFor();
  await screen('papers-1440');
  await page.locator('[data-entry]:visible h3 a').first().click();
  await page.goBack();
  assert.equal(await search().inputValue(),'friston');
  mark('Paper search Unicode/Japanese/English, AND/OR, empty, URL/reload, back/forward, detail navigation');

  const intercepted = '**/assets/search/paper-explorer.json';
  expectedRequestFailure = true;
  await page.route(intercepted, route=>route.abort());
  await visit('papers/');
  await page.locator('.explorer-error').waitFor();
  assert.equal(await page.locator('[data-entry]:visible').count(),104);
  await page.unroute(intercepted);
  await page.locator('[data-retry]').click();
  await search().waitFor();
  expectedRequestFailure = false;
  mark('Paper index error, static fallback, and retry');

  await visit('evidence/?intervention=reported&specificity=adjacent_framework');
  await search().waitFor();
  const interventionCards = page.locator('[data-entry]:visible');
  assert.ok(await interventionCards.count()>=1);
  assert.ok(await page.locator('[data-entry=AI-E038]').isVisible());
  await page.locator('[data-entry=AI-E038] h3 a').click();
  assert.match(await page.locator('.detail-aside').innerText(),/介入の報告あり[\s\S]*当該研究で実証されていない/);
  await page.locator('[data-edge-filter] li a').first().click();
  assert.ok(await page.locator('[data-edge-filter] li').count()>0);
  const showRelation = page.locator('[data-edge-filter] select');
  await showRelation.selectOption({index:1});
  assert.ok(await page.locator('[data-edge-filter] li:visible').count()>0);
  await visit('evidence/claims/?status=empirical&support=AI-P022&evidence=AI-E021');
  await search().waitFor();
  assert.ok(await page.locator('[data-entry=AI-C017]').isVisible());
  await visit('evidence/ai-e002/');
  await screen('evidence-1440');
  mark('Evidence independent axes, Claim filtering, and reciprocal relation links');

  await visit('landscape/');
  await page.locator('.map-choice select').selectOption('R03');
  assert.ok(await page.locator('[data-node-info=R03]').isVisible());
  await page.locator('.map-legend input[value=conceptual]').uncheck();
  assert.ok(await page.locator('line[data-relation=conceptual]').first().isHidden());
  await page.locator('[data-node-info=R03] h3 a').click();
  assert.ok(page.url().endsWith('/r03/'));
  await visit('landscape/');
  await page.locator('[data-network]').scrollIntoViewIfNeeded();
  await screen('landscape-1440');
  await visit('timeline/?track=robotics');
  await search().waitFor();
  assert.ok((await page.locator('[data-entry]:visible').count())<28);
  await page.locator('[data-entry]:visible a').first().click();
  assert.ok(page.url().includes('/papers/'));
  await visit('ai-robotics/');
  const compare = page.locator('[data-comparison]');
  const methods = compare.locator('input[type=checkbox]');
  await methods.first().evaluate(box=>box.closest('details').open=true);
  for (let i=0;i<3;i++) await methods.nth(i).check();
  await compare.locator('select').selectOption('objective_latex');
  assert.equal(await compare.locator('[data-method]:visible').count(),3);
  assert.ok(await methods.nth(3).isDisabled());
  await visit('brain-mind/n08/');
  assert.match(await page.locator('main').innerText(),/Evidenceカードは収録されていません/);
  mark('Research map nodes and edge types, timeline tracks, AI comparison and N08 empty evidence');

  await lab(1);
  await num('prior_r',.8);
  await control('observation').filter({hasText:''}).last().check();
  assert.match(await results.innerText(),/事後確率|事前・尤度・厳密事後/);
  await control('observation').first().check();
  await num('prior_r',0);
  await num('noise',0);
  await page.locator('.lab-error').waitFor();
  assert.match(await page.locator('.lab-error').innerText(),/不可能観測/);
  await action('reset').click();
  assert.ok(await page.locator('.lab-error').isHidden());
  await num('prior_r',1.2);
  assert.match(await page.locator('.lab-error').innerText(),/直前の有効/);
  await num('prior_r',.5);
  assert.ok(await page.locator('.lab-error').isHidden());
  mark('LAB-01 Bayesian updates, impossible observation, invalid range and reset');

  await lab(2);
  const matched = await results.innerText();
  await control('target').selectOption('mismatch');
  assert.notEqual(await results.innerText(),matched);
  await control('risk').selectOption('state');
  assert.match(await results.innerText(),/状態リスク/);
  await control('mode').first().check();
  assert.match(await results.innerText(),/厳密事後/);
  mark('LAB-02 VFE/EFE, target correction and risk switch');

  await lab(3);
  await num('precision',0);
  const uniform = await results.locator('meter').evaluateAll(meters=>meters.map(x=>x.value));
  assert.ok(uniform.every(x=>Math.abs(x-1/6)<1e-12));
  await num('reliability',.5);
  assert.equal(await control('precision').inputValue(),'0');
  await action('start').click();
  await action('step').click();
  await action('finish').click();
  await waitStatus('試行完了');
  const firstMaze = await results.innerText();
  await action('reset').click();
  await num('precision',0);
  await num('reliability',.5);
  await action('start').click();
  await action('finish').click();
  assert.equal(await results.innerText(),firstMaze);
  await screen('lab-03-1440');
  mark('LAB-03 separate precision and reliability, steps and seeded replay');

  await lab(4);
  await control('mode').last().check();
  await num('episodes',240);
  await num('runs',128);
  await page.evaluate(() => {
    document.querySelector('[data-action=run]').click();
    document.querySelector('[data-action=cancel]').click();
  });
  await waitStatus('キャンセル');
  await num('episodes',10);
  await num('runs',3);
  await action('run').click();
  await waitStatus('計算完了');
  const firstTrial = await results.innerText();
  await action('run').click();
  await waitStatus('計算完了');
  assert.equal(await results.innerText(),firstTrial);
  assert.match(firstTrial,/ε-greedy Q/);
  mark('LAB-04 paired trials, worker cancel/restart and seed reproducibility');

  await lab(5);
  await num('reliability',.7);
  await control('mode').nth(2).check();
  assert.equal(await control('reliability').inputValue(),'0.55');
  await control('mode').first().check();
  assert.equal(await control('reliability').inputValue(),'0.7');
  await control('mode').nth(1).check();
  await num('alpha',.5);
  await control('obs').last().check();
  assert.match(await results.innerText(),/Beta 事後/);
  assert.equal(await results.locator('.beta-plot polyline').count(),2);
  await action('draw').click();
  assert.match(await status.innerText(),/観測を抽出/);
  mark('LAB-05 distinct state, parameter and structure controls, fixed and sampled observation');

  await lab(6);
  await control('truth').selectOption('outside');
  await control('sequence').selectOption('fixed');
  await action('start').click();
  await action('step').click();
  await action('finish').click();
  await waitStatus('問い合わせ完了');
  assert.match(await results.innerText(),/候補内には正解なし/);
  assert.match(await results.innerText(),/誤確定/);
  await action('reset').click();
  await control('selection').selectOption('manual');
  await control('ball0').selectOption('2');
  await control('ball1').selectOption('1');
  await action('start').click();
  await action('step').click();
  await action('stop').click();
  assert.match(await results.innerText(),/真の設定/);
  mark('LAB-06 fixed candidate-outside false commitment, manual questions and stop');

  await lab(7);
  await control('preset').selectOption('positive');
  await page.evaluate(() => {
    document.querySelector('[data-action=run]').click();
    document.querySelector('[data-action=cancel]').click();
  });
  await waitStatus('キャンセル');
  await action('run').click();
  await waitStatus('計算完了');
  assert.match(await results.innerText(),/ビームのGが大きく/);
  const downloadPromise = page.waitForEvent('download');
  await action('csv').click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(),'LAB-07-browser-demo.csv');
  mark('LAB-07 worker cancel/restart, exact versus beam regret and CSV');

  for (const [old, canonical] of Object.entries(aliases)) {
    await visit('papers/'+old+'/');
    await page.waitForURL('**/papers/'+canonical+'/');
    assert.ok(await page.locator('main h1').count());
  }
  const missing = await page.goto(base+'papers/unknown-route/');
  assert.equal(missing.status(),404);
  assert.ok(await page.getByRole('heading',{name:'ページが見つかりません'}).isVisible());
  await page.locator('main').getByRole('link',{name:'Home'}).click();
  assert.equal(page.url(),base);
  await visit('mathematics/eq-019/',alt);
  assert.ok(await page.locator('math').count());
  await page.reload();
  await widthCheck();
  await visit('papers/?q=ai-p040',alt);
  await awaitCount('1件');
  await visit('labs/lab-07/',alt);
  await page.locator('.lab-form').waitFor();
  await action('run').click();
  await waitStatus('計算完了');
  mark('Two aliases, HTTP 404, deep links and second nested project prefix');

  await page.setViewportSize({width:375,height:850});
  await visit();
  await screen('home-375');
  const menu = page.locator('.mobile-nav summary');
  await menu.focus();
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('.mobile-nav nav').isVisible());
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/getting-started/');
  await visit('mathematics/eq-019/');
  await page.locator('.math-scroll').first().scrollIntoViewIfNeeded();
  await screen('equation-375');
  await lab(6);
  await page.locator('.lab-shell h2').scrollIntoViewIfNeeded();
  await screen('lab-06-375');
  mark('Mobile keyboard navigation and screenshot capture');

  for (const id of ['home','paper-explorer','eq-019','landscape','ai-p040','ai-e002','lab-03','lab-06']) {
    await visit(routes.find(row=>row.id===id).path);
    await page.addScriptTag({path:axePath});
    const audit = await page.evaluate(() => axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));
    const violations = audit.violations.map(item=>({id:item.id,impact:item.impact,targets:item.nodes.map(node=>node.target)}));
    report.a11y.push({id,violations,passes:audit.passes.length,incomplete:audit.incomplete.map(x=>x.id)});
  }
  assert.deepEqual(report.a11y.flatMap(item=>item.violations),[]);
  mark('axe WCAG 2 A/AA and 2.1 AA × 8 key routes');

  assert.deepEqual(issues,[]);
  mark('No unexpected JavaScript exceptions or resource failures');
} catch (error) {
  report.error = error.stack;
  report.url = page.url();
  await page.screenshot({path:`${screens}/last-failure.png`}).catch(()=>{});
  throw error;
} finally {
  report.issues = issues;
  writeFileSync('reports/step5/browser.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();
  await context.close().catch(()=>{});
  for (const server of servers) server.close();
}
