import {counts, data, figures, siteConfig, navigation, origin, read, recordFor, routeFor, routes, siteName, version} from './site-data.mjs';
import {cards, countsBlock, domainMap, evidenceAxes, renderWidget, resources, seriesBlock} from './components.mjs';
import {classes, label, statusName} from './explorer-config.mjs';
import {createContext, details, escape as e, external, fields, format, list, markdown, paragraph, pill, section, table} from './html.mjs';

const navigationLabels = {
  'getting-started': 'はじめに', landscape: '研究マップ', mathematics: '数理', 'paper-explorer': '論文',
  labs: 'Labs', 'evidence-explorer': 'Evidence', 'reading-guide': '読書ガイド', glossary: '用語集', about: 'About & Data',
};
function nav(ctx, ids) {
  const ancestors = new Set([ctx.route.id]);
  let parent = ctx.route.parent_id;
  while (parent) {
    ancestors.add(parent);
    parent = routeFor(parent).parent_id;
  }
  return ids.map(id => ctx.link(id, navigationLabels[id], [
    id === ctx.route.id ? 'aria-current="page"' : '',
    ancestors.has(id) ? 'class="current"' : '',
  ].filter(Boolean).join(' '))).join('');
}
function breadcrumbs(ctx) {
  const chain = [];
  let parent = ctx.route.parent_id;
  while (parent) {
    const route = routeFor(parent);
    if (!route || chain.includes(parent)) throw new Error(`Invalid parent of ${ctx.route.id}`);
    chain.unshift(parent);
    parent = route.parent_id;
  }
  return chain.length ? `<nav class="breadcrumbs" aria-label="パンくず"><ol>${chain.map(id =>
    `<li>${ctx.link(id, id === 'home' ? 'Home' : routeFor(id).title_ja)}</li>`).join('')}<li aria-current="page">${e(ctx.route.title_ja)}</li></ol></nav>` : '';
}
function seriesNav(footer = false) {
  return '<nav class="wrap series-nav'+(footer?' series-footer':'')+'" aria-label="研究シリーズと個人サイト"><a href="https://aokikenichi.github.io/">個人サイトへ戻る</a><span class="series-label">研究シリーズ</span><a href="https://aokikenichi.github.io/jepa-research-landscape/">JEPA</a><a href="https://aokikenichi.github.io/successor-representation-landscape/">SR</a><a href="https://aokikenichi.github.io/active-inference-research-landscape/" aria-current="true">能動推論</a></nav>';
}
export function layout(ctx, {title, description, body, missing = false}) {
  const fullTitle = ctx.route.id === 'home' ? siteName : `${title} | ${siteName}`;
  const canonical = new URL(ctx.route.path, origin).href;
  const script = `${ctx.root}assets/scripts/main.mjs`;
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(fullTitle)}</title><meta name="description" content="${e(description)}">
${missing ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${e(canonical)}">`}
<meta property="og:type" content="website"><meta property="og:locale" content="ja_JP">
<meta property="og:site_name" content="${siteName}"><meta property="og:title" content="${e(fullTitle)}">
<meta property="og:description" content="${e(description + ` · ${version} · 調査基準日 ${siteConfig.research_cutoff}`)}"><meta property="og:url" content="${e(canonical)}">
<meta name="research-cutoff" content="${siteConfig.research_cutoff}"><meta name="application-version" content="${version}">
<link rel="icon" href="${ctx.root}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ctx.root}assets/katex/katex.min.css"><link rel="stylesheet" href="${ctx.root}assets/site.css">
<script type="module" src="${script}"></script></head>
<body class="page-${ctx.route.id}"><a class="skip" href="#main">本文へ移動</a>
<header class="site-header"><div class="wrap masthead">
${ctx.link('home', '', 'class="brand" aria-label="Active Inference Research Landscape ホーム"').replace('></a>',
  '><span class="brand-symbol" aria-hidden="true">∴</span><span><strong>Research Landscape</strong><small>VOL. 03 · ACTIVE INFERENCE</small></span></a>')}
<nav class="desktop-nav" aria-label="主ナビゲーション">${nav(ctx, navigation.primary)}</nav>
<details class="mobile-nav"><summary>メニュー</summary><nav aria-label="主ナビゲーション">${nav(ctx, navigation.mobile)}</nav></details>
</div>${seriesNav()}</header>
<main class="wrap" id="main" tabindex="-1">${breadcrumbs(ctx)}${body}</main>
<footer class="site-footer"><div class="wrap footer-inner"><div><strong>${siteName}</strong>
<p>Research Landscape Vol. 03 · ${version} · 調査基準日 ${siteConfig.research_cutoff}</p></div>
<nav aria-label="補助ナビゲーション">${nav(ctx, navigation.footer)}</nav></div>${seriesNav(true)}</footer></body></html>`;
}
function home(ctx, source) {
  const [intro, remaining] = source.split('{{figure:FIG-01}}');
  const [, , question, japaneseQuestion, ...leadParts] = intro.trim().split(/\n\n+/);
  const lead = leadParts.join('\n\n');
  const content = remaining.replace(/^\s*\[\[getting-started-30s\]\].*\n/, '')
    .replace('{{widget:counts}}', '').replace('{{widget:reading-paths}}', '')
    .replace(/\n## Research Landscape[\s\S]*$/, '');
  const link = (id, text, css) => ctx.link(id, text, `class="cta ${css}"`);
  const learning = [
    ['getting-started-30s', '30秒', '観測と行動の循環'],
    ['getting-started-5m', '5分', '駅の例で考える'],
    ['getting-started-30m', '30分', '数理とLabを試す'],
  ];
  return `<section class="hero"><div class="hero-copy">
    <p class="eyebrow">研究ポータル <span>／</span> Research Landscape Vol. 03</p>
    <h1 lang="en">Active Inference<br><span>Research Landscape</span></h1>
    <p class="hero-question" lang="en">${e(question?.replaceAll('**', ''))}</p>
    <p class="hero-jp">${e(japaneseQuestion)}</p>
    <div class="hero-actions">${link('getting-started-30s', '30秒で理解する →', 'primary')}
      ${link('lab-01', '最初のLabを試す', 'secondary')}</div></div>
    <div class="hero-art">${ctx.figure('FIG-01')}</div></section>
    ${countsBlock(ctx)}
    <section class="section learning"><div class="section-heading"><h2>時間で選ぶ入門</h2>${ctx.link('reading-guide', '読書ガイド →')}</div>
    <div class="learning-grid">${learning.map(([id, time, title]) =>
      `<article class="learning-item"><h3>${ctx.link(id, time + ' · ' + title)}</h3><span aria-hidden="true">↗</span></article>`).join('')}</div></section>
    <div class="home-body"><div class="intro-prose">${markdown(ctx, lead, renderWidget)}</div>
    ${markdown(ctx, content, renderWidget)}
    <form class="home-search" action="${ctx.root}papers/" method="get" role="search" aria-label="論文を探す">
      <label>論文を探す<input type="search" name="q" placeholder="タイトル、著者、論文ID"></label>
      <button type="submit">Paper Explorerで検索</button>
    </form>
    ${renderWidget(ctx, 'reading-paths')}
    ${section('Evidence & Critiques', paragraph('Claimの成立条件と、観測・比較・介入がどこまで根拠になるかを確認できます。') +
      `<p>${ctx.link('evidence-explorer')} · ${ctx.link('claim-explorer')} · ${ctx.link('critiques')}</p>`)}
    ${section('Research Landscape シリーズ', seriesBlock(ctx) + `<p>${ctx.link('beyond-llms', 'Beyond LLMs · 予測から行動へ →')}</p>`, 'wide-section')}</div>`;
}
function header(ctx, title, kicker, description) {
  return `<header class="page-heading"><p class="eyebrow">${e(kicker)}</p><h1>${e(title)}</h1>${description ? paragraph(description) : ''}
  ${ctx.route.id === 'paper-explorer' ? '<p class="small">Paper Explorer</p>' : ''}</header>`;
}
function related(ctx, title, ids) {
  return section(title, ctx.idList(ids, {showId: true}));
}
function linksByCategory(ctx, groups) {
  const items = groups.filter(([, ids]) => ids?.length).map(([title, ids]) => details(title, ctx.idList(ids, {showId: true})));
  return items.length ? section('関連する研究・教材', items.join(''), 'related') : '';
}
function evidenceLinks(ctx, edges, outgoing) {
  if (!edges.length) return paragraph('この項目に直接対応する根拠カードの登録はありません。');
  const types = [...new Set(edges.map(edge => edge.relation_type))];
  return `<div data-edge-filter><label hidden>関係の種類<select><option value="">すべての関係</option>
    ${types.map(type => `<option value="${e(type)}">${e(label(type))}</option>`).join('')}</select></label>
    <ul class="edge-list">${edges.map(edge => `<li data-type="${e(edge.relation_type)}">${pill(label(edge.relation_type))}
      ${ctx.link(outgoing ? edge.evidence_id : edge.claim_id)}${paragraph(edge.rationale_ja)}</li>`).join('')}</ul></div>`;
}
function publication(row) {
  const wording = {published: '学術誌掲載（個別の査読方法は出典を参照）', preprint: 'プレプリント（収録版は未査読）',
    conference: '会議発表・会議録（査読の詳細は個別の出典を参照）', book_chapter: '書籍の章', technical_report: '技術報告'};
  return e(wording[row.publication_status] ?? label(row.publication_status));
}
function paperDetail(ctx, row) {
  const originLink = row.source_urls.find(url => !url.includes('/pdf/'));
  const primary = originLink ? external(originLink, '原典・書誌を開く ↗') : '利用可能な原典URLは確認中';
  const fullText = row.full_text_url ? external(row.full_text_url, '全文を開く ↗') : '全文の入手状況は未確認';
  const relations = data.paper_relations.filter(edge => [edge.source_paper_id, edge.target_paper_id].includes(row.id));
  const timeline = data.timeline.filter(event => row.timeline_ids.includes(event.id));
  const researchers = data.researchers.filter(item => row.researcher_ids.includes(item.id));
  const readings = data.reading_paths.filter(path => path.paper_ids.includes(row.id));
  const verifies = {existence:'書誌の実在', bibliography:'書誌の照合', full_text:'原典の確認範囲',
    claim_support:'主張との対応', direct_http:'Step 4 直接HTTP'};
  const main = `<p class="paper-en" lang="en">${e(row.title_en)}</p><p class="paper-authors">${e(row.authors.join(' · '))}</p>
  <div class="tags">${[row.difficulty, row.importance, row.evidence_type].filter(Boolean).map(pill).join('')}</div>
  <p class="paper-actions">${primary} <span aria-hidden="true">·</span> ${fullText}</p>
  ${section('研究の概要', paragraph(row.summary_ja) + (row.publication_note ?
    `<p class="notice">${e(row.publication_note)}</p>` : ''))}
  ${row.id === 'AI-P103' ? '<p class="notice">質問・検索・ツール利用を文脈獲得として扱う関連研究として採録。arXiv公式書誌とDOI、PDFの抄録・序論をStep 5で確認しました。実験結果全体の監査と独立再現は未実施です。</p>' : ''}
  ${row.id === 'AI-P040' ? section('特集と原実験の確認範囲',
    ctx.idList(['artificial-reasoning','technical-notes','LAB-05','LAB-06','EQ-030','EQ-031'], {showId:true}) +
    paragraph('技術ノートに有限計算の独立検証・固定版コードの静的監査・出版用実験の未確認条件を掲載しています。')) : ''}
  ${linksByCategory(ctx, [['研究領域', row.domain_ids], ['脳・認知のサブ領域',row.subdomain_ids],
    ['数理解説', row.equation_ids], ['Claim',row.claim_ids],['Evidence',row.evidence_ids],['Interactive Labs',row.lab_ids],
    ['未解決の研究課題',row.open_question_ids],['関連文献',row.related_paper_ids]])}
  ${section('文献間の関係', relations.length ? table('確認済みの引用と編集上の関係を識別', ['起点','接続先','区分','根拠'],
    relations.map(edge => [ctx.link(edge.source_paper_id, edge.source_paper_id),ctx.link(edge.target_paper_id,edge.target_paper_id),
      edge.citation_verified ? '確認済みの引用' : '編集上の概念的関連',e(edge.description_ja)])) : '')}
  ${section('研究史と読書経路', list(timeline.map(item => `${e(item.period)} · ${e(item.summary_ja)} · ${ctx.link('timeline')}`)
    .concat(readings.map(item => `${e(item.title_ja)} · ${ctx.link('reading-guide')}`))))}
  ${section('関連研究者', list(researchers.map(item => `${e(item.name_en)} · ${e(item.focus_ja)}`)))}
  ${section('出典', resources(ctx,row))}`;
  const aside = `<aside class="detail-aside" aria-label="書誌と確認範囲"><h2>書誌と版</h2>${fields([
    ['発表年',format(row.year)],['掲載先',format(row.venue)],
    ['巻・号・記事',format([row.volume,row.issue,row.pages_or_article].filter(Boolean).join(' · '))],
    ['DOI',row.doi ? external('https://doi.org/'+row.doi,row.doi) : '未確認'],
    ['arXiv',row.arxiv_id ? external('https://arxiv.org/abs/'+row.arxiv_id,row.arxiv_id) : '未確認'],
    ['オンライン初出',format(row.online_first)],['Version of Record 日付',format(row.version_of_record)],
    ['査読・出版区分',publication(row)],['Open Access',e(label(row.open_access))],['確認日',format(row.checked_on)],
  ])}${row.versions.length ? details('他の版', list(row.versions.map(item => item.url ?
    external(item.url, [label(item.type),item.id,item.date,item.title].filter(Boolean).join(' · ')) : e(item.id ?? item.type)))) : ''}
  <h2>どこまで確認したか</h2>${fields(Object.entries(verifies).map(([key,text]) => [text,e(label(row.verification_dimensions?.[key]))]))}</aside>`;
  return `<div class="detail-grid"><div class="detail-prose">${main}</div>${aside}</div>`;
}
function evidenceDetail(ctx,row) {
  const sample = row.sample_size_status === 'checked_primary' && row.sample_size ?
    e(Array.isArray(row.sample_size) ? row.sample_size.map(group => `${group.group ?? '標本'} n=${group.n}`).join(' · ') : row.sample_size) :
    '原典照合済みの数値は未掲載';
  return `<div class="detail-grid"><div class="detail-prose">
  ${section('報告された結果', paragraph(row.finding_ja))}
  ${section('範囲と限界', paragraph(row.limitations_ja) +
    (row.alternative_explanation_ja ? paragraph(row.alternative_explanation_ja) : paragraph('代替説明の確認範囲は出典を参照。')))}
  ${section('著者の解釈', paragraph(row.authors_interpretation_ja))}
  ${section('このEvidenceに関連するClaim', evidenceLinks(ctx,data.claim_evidence_relations.filter(edge => edge.evidence_id===row.id),false))}
  ${linksByCategory(ctx,[['論文',row.paper_ids],['研究領域',row.domain_ids],['脳・認知のサブ領域',row.subdomain_ids],
    ['Interactive Labs',data.labs.filter(lab => lab.evidence_ids.includes(row.id)).map(x=>x.id)]])}
  ${row.paper_ids.includes('AI-P040') ? related(ctx,'原実験と監査',['artificial-reasoning','technical-notes']) : ''}
  ${section('出典と確認箇所', paragraph(row.source_locator) + resources(ctx,row))}</div>
  <aside class="detail-aside"><h2>評価の独立軸</h2>${fields([...evidenceAxes(row), ['対象',format(row.subject_ja)],
    ['標本数',sample], ['照合範囲',e(label(row.sample_size_status))], ['評価指標',format(row.outcome_metric_ja)],
    ['比較対象',format(row.comparison_models.join(' · '))], ['介入対象',format(row.causal_intervention.target_ja)]])}</aside></div>`;
}
function claimDetail(ctx,row) {
  return `<div class="detail-prose">${section('編集上の評価', `<p>${pill(statusName(row.status))} ${pill(classes(row.category))}</p>` +
    paragraph(row.assessment_ja) + paragraph(row.step3_reason_ja) + fields([
      ['根拠の種別',format(row.evidence_type)], ['確認範囲',e(label(row.verification))], ['確認日',format(row.checked_on)],
    ]))}
  ${section('関連Evidenceと根拠の役割',evidenceLinks(ctx,data.claim_evidence_relations.filter(edge => edge.claim_id===row.id),true))}
  ${related(ctx,'支持論文',row.support_paper_ids)}${related(ctx,'批判・比較論文',row.critical_paper_ids)}
  ${related(ctx,'未解決の研究課題',data.open_questions.filter(item=>item.claim_ids.includes(row.id)).map(x=>x.id))}
  ${section('出典',resources(ctx,row))}</div>`;
}
function simpleDetail(ctx,row) {
  if (ctx.route.template === 'glossary-detail') return `<div class="detail-prose"><p class="paper-en" lang="en">${e(row.term_en)}</p>
    ${section('定義',paragraph(row.definition_ja))}${linksByCategory(ctx,[['数式',row.equation_ids],['論文',row.paper_ids],['研究領域',row.domain_ids]])}</div>`;
  return `<div class="detail-prose"><p class="paper-en" lang="en">${e(row.title_en)}</p><p>${pill(row.category)} ${pill(row.difficulty)}</p>
    ${section('次の実験・調査',paragraph(row.next_step_ja))}
    ${linksByCategory(ctx,[['Claim',row.claim_ids],['Evidence',row.evidence_ids],['論文',row.paper_ids],['研究領域',row.domain_ids]])}
    ${section('出典',resources(ctx,row))}</div>`;
}
function articleSupplement(ctx, row) {
  const id = ctx.route.id;
  const secondary = navigation.secondary[id];
  const supplementalNav = secondary ? section('関連セクション',ctx.idList(secondary),'secondary-nav') : '';
  const extras = {
    'ai-robotics': () => section('研究用ソフトウェア', list(data.software.map(item =>
      `${external(item.implementation_url, item.title_ja)} · ${e(item.scope_ja)}`))),
    precision: () => table('精度と選好の強さの用法', ['用語','区分','意味','根拠'],
      data.precision_terms.map(item => [e(item.term_ja),e(item.category),e(item.definition_ja),ctx.idList([...item.paper_ids,...item.evidence_ids])])),
    mathematics: () => section('数式の依存関係', details('関係一覧を開く', table('数式と前提概念', ['起点','関連する式','関係'],
      data.concept_dependencies.map(edge => [ctx.link(edge.from_equation_id),ctx.link(edge.to_equation_id),e(edge.type)])))),
    'artificial-reasoning': () => linksByCategory(ctx,[['論文と技術ノート',['AI-P040','technical-notes']],['数理',['EQ-030','EQ-031']],
      ['Interactive Labs',['LAB-05','LAB-06']],['Claim・Evidence',['AI-C029','AI-C030','AI-C031','AI-C034','AI-E030','AI-E031','AI-E032','AI-E033']]]),
    'technical-notes': () => `<p class="notice">出版用MATLAB/SPMでの完全再現は未実施です。有限計算の独立再計算、固定版コードの静的比較、原論文の記載を以下に示します。</p>` +
      linksByCategory(ctx,[['解説・論文・教材',['artificial-reasoning','AI-P040','LAB-05','LAB-06','EQ-030','EQ-031']],
        ['Claim',data.technical_notes.flatMap(x=>x.claim_ids)],['Evidence',data.technical_notes.flatMap(x=>x.evidence_ids)]]),
    'beyond-llms': () => section('三巻の比較と研究仮説', seriesBlock(ctx) + table('関係の確認範囲', ['区分','枠組み','記録','根拠'],
      data.framework_links.map(item => [e(item.status === 'established_in_scope' ? 'Established · 確認範囲内' :
        item.status === 'conceptual' ? 'Conceptual · 概念的比較' : label(item.status)),e(item.frameworks.join(' · ')),
        e(item.text_ja),ctx.idList(item.paper_ids)]))),
    about: () => section('原典監査の残件', list([
      ctx.link('AI-P103', 'AI-P103 · 採録根拠と全文の確認範囲'),ctx.link('AI-P040','AI-P040 · 版とオンライン初出'),
      ctx.link('technical-notes','Three-ball · 出版図と固定版コードの比較'),
      'サンプル数・効果量・独立追試は、原典で照合できた範囲を個々のEvidenceで示しています。',
    ])),
  };
  if (Object.hasOwn(extras,id)) return supplementalNav + extras[id]();
  if (ctx.route.template === 'domain-detail') {
    const papers = row.paper_ids;
    const team = data.research_groups.filter(item => item.domain_ids.includes(row.id));
    const researchers = data.researchers.filter(item => item.paper_ids.some(paper => papers.includes(paper)));
    const neighbors = data.domain_relations.filter(edge => [edge.source_domain_id,edge.target_domain_id].includes(row.id))
      .map(edge => edge.source_domain_id === row.id ? edge.target_domain_id : edge.source_domain_id);
    const kinds = [['数理',data.equations],['Evidence',data.evidence],['Labs',data.labs],['研究課題',data.open_questions]];
    return linksByCategory(ctx,[['代表論文',papers],['隣接領域',neighbors],...kinds.map(([title,rows]) =>
      [title,rows.filter(item => item.domain_ids.includes(row.id)).map(x => x.id)])]) +
      section('関連研究者・研究グループ',list([...researchers.map(item => `${e(item.name_en)} · ${e(item.focus_ja)}`),
        ...team.map(item => `${e(item.title_ja)} · ${item.paper_ids.slice(0,3).map(paper=>ctx.link(paper,paper)).join(' · ')}`)]));
  }
  if (ctx.route.template === 'subdomain-detail') return row.evidence_ids.length ?
    linksByCategory(ctx,[['関連Evidence',row.evidence_ids],['関連論文',row.paper_ids],['研究領域',row.domain_ids]]) :
    section('Evidenceの収録範囲', paragraph('このサブ領域に直接結びつくEvidenceカードは収録されていません。') + ctx.link('evidence-explorer'));
  if (ctx.route.template === 'equation-detail') return `<details class="latex-source"><summary>LaTeXソース</summary>
    <pre><code>${e(row.latex.replaceAll('\\\\','\\'))}</code></pre><button type="button" data-copy hidden>LaTeXをコピー</button><span role="status"></span></details>` +
    linksByCategory(ctx,[['関連する用語',data.glossary.filter(item => item.equation_ids.includes(row.id)).map(x=>x.id)],
      ['研究領域',row.domain_ids],['関連する式',row.related_equation_ids],['関連Lab',row.lab_ids]]);
  if (ctx.route.template === 'lab-detail') return linksByCategory(ctx,[['数理',row.equation_ids],
    ['論文',row.paper_ids],['Evidence',row.evidence_ids],
    ['関連解説', ['LAB-05','LAB-06'].includes(row.id) ? ['artificial-reasoning','technical-notes','AI-P040','EQ-030','EQ-031'] : []]]) +
    section('再計算と参照コード', `<p><a href="${ctx.root}lab-reference/reference-python.zip">Python参照実装・固定ケースを取得</a></p>`);
  return supplementalNav;
}
const labelForTemplate = {'paper-detail':'Paper Explorer', 'claim-detail':'Claim', 'evidence-detail':'Evidence',
  'equation-detail':'Mathematics', 'lab-detail':'Interactive Labs', 'domain-detail':'Research Landscape',
  'subdomain-detail':'Brain & Mind', 'question-detail':'Open Research Questions', 'glossary-detail':'Glossary'};
export function page(route) {
  const ctx = createContext(route);
  const record = recordFor(route.id);
  const source = route.content_path ? read(route.content_path) : '';
  const title = source.match(/^# (.*)/)?.[1] ?? route.title_ja;
  const description = record?.summary_ja ?? record?.finding_ja ?? record?.assessment_ja ?? record?.problem_ja ??
    record?.goal_ja ?? record?.definition_ja ?? record?.scope_ja ??
    `${title} · 能動推論の研究・数理・実験をたどる公開研究ポータル。調査基準日 ${siteConfig.research_cutoff}。`;
  if (route.id === 'home') return layout(ctx,{title,description,body:home(ctx,source)});
  if (!source && !record) throw new Error(`Missing record for ${route.id}`);
  const heading = header(ctx,title,record ? `${labelForTemplate[route.template]} · ${record.id}` : 'Active Inference Research Landscape',
    record?.problem_ja ?? record?.goal_ja);
  if (!source) {
    const body = route.template === 'paper-detail' ? paperDetail(ctx,record) : route.template === 'evidence-detail' ?
      evidenceDetail(ctx,record) : route.template === 'claim-detail' ? claimDetail(ctx,record) : simpleDetail(ctx,record);
    return layout(ctx,{title,description,body:heading+body});
  }
  const prose = markdown(ctx,source.replace(/^# .*\n+/, ''),(context, id) =>
    route.id === 'landscape' && id === 'domains' ? domainMap(context) + renderWidget(context,id) : renderWidget(context,id));
  const missingFigures = figures.filter(item => item.page_ids.includes(route.id) && !ctx.seenFigures.has(item.id));
  const figureGallery = missingFigures.length ? section('関連図解',missingFigures.map(item=>ctx.figure(item.id)).join(''), 'wide-section') : '';
  const long = ctx.headings.length >= 3;
  const toc = long ? `<aside class="toc">${details('このページの内容',list(ctx.headings.map(item=>`<a href="#${item.id}">${e(item.text)}</a>`)), 'open')}</aside>` : '';
  const supplement = articleSupplement(ctx,record);
  const body = heading + `<div class="article-grid${long ? ' with-toc' : ''}">${toc}<article class="manuscript">
    ${prose}${figureGallery}${supplement}</article></div>`;
  return layout(ctx,{title,description,body});
}
