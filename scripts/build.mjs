import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {aliases, aliasPattern, counts, csvDatasets, data, figures, json, jsonText, origin, routes, routeFor, tokens, version} from './site-data.mjs';
import {createContext, escape, math, mathLog} from './html.mjs';
import {layout, page} from './pages.mjs';
import {searchIndex} from './components.mjs';
import {explorers} from './explorer-config.mjs';

const stage = mkdtempSync(resolve('.site-build-'));
function write(path, value) {
  const file = join(stage,path);
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,value);
}
function copy(source, path) {
  const file = join(stage,path);
  mkdirSync(dirname(file),{recursive:true});
  cpSync(source,file,{recursive:true});
}
function csv(rows) {
  if (!rows.length) return 'id\n';
  const keys = [...new Set(rows.flatMap(row=>Object.keys(row)))];
  const cell = input => {
    let value = input == null ? '' : typeof input === 'object' ? JSON.stringify(input) : String(input);
    if (typeof input === 'string' && /^[=+@\-\t\r]/.test(value)) value = "'" + value;
    return '"' + value.replaceAll('"','""') + '"';
  };
  return [keys.map(cell).join(','), ...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\r\n')+'\r\n';
}
const fixedPlanning = json('labs/expected_outputs/LAB-07.json').cases;
const experimentConfig = prefix => json(`labs/reference_python/experiments/${readdirSync('labs/reference_python/experiments').find(x=>x.startsWith(prefix))}/config.json`);

try {
  const publishedFigures = new Set();
  for (const route of routes) {
    if (route.path !== './' && !/^(?:[a-z0-9-]+\/)+$/.test(route.path)) throw new Error(`Invalid output path ${route.path}`);
    const html = page(route);
    if (/\[\[[\w-]+\]\]|\{\{(?:figure|widget):[\w-]+\}\}/.test(html)) throw new Error(`Unexpanded reference on ${route.id}`);
    for (const match of html.matchAll(/assets\/figures\/(FIG-\d+)\.svg/g)) publishedFigures.add(match[1]);
    write(join(route.path,'index.html'),html);
  }
  for (const row of data.equations) {
    math(row.latex.replaceAll('\\\\','\\'), true, row.id + ':canonical');
    if (!mathLog.some(item => item.page === row.id.toLowerCase() && item.display && item.pass)) {
      throw new Error(`Missing rendered formula on ${row.id}`);
    }
  }
  for (const figure of figures) {
    if (!publishedFigures.has(figure.id)) throw new Error(`No generated page uses ${figure.id}`);
    copy(figure.svg_path,'assets/figures/'+figure.id+'.svg');
  }
  for (const [old, id] of Object.entries(aliases)) {
    const path = aliasPattern.replace('{old_id}',old);
    const target = routeFor(id);
    const ctx = createContext({path, id:old, title_ja:'文献IDの変更', parent_id:'paper-explorer'});
    const targetPath = ctx.root+target.path;
    write(join(path, 'index.html'),`<!doctype html><html lang="ja"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
      <meta http-equiv="refresh" content="0; url=${escape(targetPath)}">
      <title>文献IDの変更</title><link rel="canonical" href="${new URL(target.path,origin).href}"></head>
      <body><main><h1>文献IDの変更</h1><p>${old.toUpperCase()}は${ctx.link(id,id.toUpperCase())}へ移動しました。</p></main></body></html>`);
  }
  const notFound = createContext({path:'./',id:'missing',title_ja:'ページが見つかりません',parent_id:null});
  notFound.root = origin.pathname;
  notFound.link = (id,text,extra='') => {
    const target = routeFor(id);
    return `<a href="${escape(new URL(target.path, origin).pathname)}" ${extra}>${escape(text ?? target.title_ja)}</a>`;
  };
  write('404.html',layout(notFound,{title:notFound.route.title_ja,description:'ページが見つかりません。',missing:true,
    body:`<div class="page-heading"><h1>ページが見つかりません</h1>
    <p>URLを確認するか、一覧から探してください。</p><p>${notFound.link('home','Home')} · ${notFound.link('paper-explorer')} ·
    ${notFound.link('evidence-explorer')} · ${notFound.link('mathematics')}</p></div>`}));
  for (const [name, rows] of Object.entries(data)) {
    write('data/'+name+'.json',jsonText(rows)+'\n');
    if (csvDatasets.includes(name)) write('data/'+name+'.csv',csv(rows));
  }
  for (const key of Object.keys(explorers)) write('assets/search/'+key+'.json',jsonText(searchIndex(key))+'\n');
  write('assets/lab-models.json',jsonText({
    efe: experimentConfig('exp02'), sensors: experimentConfig('exp05'),
    planning: fixedPlanning.find(item=>item.name==='limit').input,
    positive: fixedPlanning.find(item=>item.name==='positive_regret').input,
  }));
  const cssVars = {...tokens.color,...tokens.type};
  write('assets/site.css',`:root{${Object.entries(cssVars).map(([key,value])=>`--${key.replaceAll('_','-')}:${value};`).join('')}
    --wrap:${tokens.layout.max_px}px;--radius:${tokens.ui.radius_px}px;--target:${tokens.ui.touch_target_px}px;--outline:${tokens.ui.focus_outline_px}px;
    ${tokens.space_px.map(x=>`--space-${x}:${x}px;`).join('')}}\n`+readFileSync('src/styles/site.css','utf8'));
  copy('src/scripts','assets/scripts');
  copy('src/icon.svg','assets/icon.svg');
  copy('src/vendor/katex/katex.min.css','assets/katex/katex.min.css');
  copy('src/vendor/katex/fonts','assets/katex/fonts');
  copy('src/vendor/katex/LICENSE','assets/katex/LICENSE.txt');
  const referenceZip = join(stage,'lab-reference','reference-python.zip');
  mkdirSync(dirname(referenceZip),{recursive:true});
  execFileSync(process.env.PYTHON ?? 'python3',['scripts/reference-archive.py',referenceZip]);
  write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    routes.map(route=>`<url><loc>${escape(new URL(route.path,origin).href)}</loc></url>`).join('')+'</urlset>');
  write('robots.txt',`User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml',origin)}\n`);
  write('.nojekyll','');
  const errors = mathLog.filter(item=>!item.pass);
  if (errors.length) throw new Error(JSON.stringify(errors,null,2));
  mkdirSync('reports/step5',{recursive:true});
  writeFileSync('reports/step5/build.json',JSON.stringify({version, canonical:routes.length, aliases:Object.keys(aliases).length,
    pages:routes.length+Object.keys(aliases).length+1, manuscripts: routes.filter(route=>route.content_path).length,
    figures:publishedFigures.size, math:mathLog.reduce((result,item)=>(result[item.page]=(result[item.page]??0)+1,result),{}), counts},null,2)+'\n');
  rmSync('dist',{recursive:true,force:true});
  renameSync(stage,'dist');
  console.log(`Built ${routes.length} canonical pages, ${Object.keys(aliases).length} redirects, a 404 page, ${publishedFigures.size} figures and ${mathLog.length} rendered/canonical formula checks`);
} finally {
  if (existsSync(stage)) rmSync(stage,{recursive:true,force:true});
}
