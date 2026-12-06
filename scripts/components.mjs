import {csvDatasets, counts, data, json, nameOf, recordFor, routeFor, series, version, siteConfig, widgets} from './site-data.mjs';
import {classes, explorers, label, statusName, valuesFor} from './explorer-config.mjs';
import {articleList, details, escape as e, external, fields, format, list, math, paragraph, pill, section, table} from './html.mjs';

export const cards = (ctx, rows, descriptions, meta = () => '') => articleList(rows, row =>
  `<article class="record"><div class="record-meta">${e(row.id)}${meta(row) ? ' · ' + e(meta(row)) : ''}</div>
  <h3>${routeFor(row.id) ? ctx.link(row.id) : e(nameOf(row))}</h3>${paragraph(descriptions(row))}</article>`, 'card-grid');

export function countsBlock(ctx) {
  const metrics = [['papers', '正規文献', 'paper-explorer'], ['domains', '研究領域', 'landscape'],
    ['equations', '数理解説', 'mathematics'], ['claims', 'Claim', 'claim-explorer'],
    ['evidence', 'Evidence', 'evidence-explorer'], ['labs', 'Interactive Labs', 'labs']];
  return `<section class="metrics" aria-label="収録データ">${metrics.filter(([key]) => counts[key] > 0).map(([key, name, route]) =>
    ctx.link(route, '', `class="metric" aria-label="${e(name)} ${counts[key]}件"`).replace('></a>',
      `><strong>${counts[key]}</strong><span>${e(name)}</span></a>`)).join('')}</section>`;
}

export const seriesBlock = ctx => `<div class="series-grid">${series.map(([volume, name, theme, url]) =>
  `<article class="series-item"><div class="record-meta">${volume}</div><h3>${url ? external(url, name) : ctx.link('home', name)}</h3>
  <div lang="en">${e(theme)}</div></article>`).join('')}</div>`;

export function evidenceAxes(row) {
  const intervention = row.causal_intervention;
  return [
    ['Evidence Type', format(row.evidence_type)], ['Study Design', e(label(row.study_design))],
    ['Directness', e(label(row.directness))],
    ['Active Inference Specificity', e(label(row.active_inference_specificity))],
    ['Competitor Comparison', e(label(row.competitor_comparison))],
    ['Causal Intervention', e(label(intervention.status))],
    ['Active Inference固有の機構の因果的実証', intervention.demonstrates_aif_specific_mechanism === true ? '根拠あり' :
      intervention.demonstrates_aif_specific_mechanism === false ? '当該研究で実証されていない' : '未確認・該当評価なし'],
    ['Independent Replication', e(label(row.independent_replication))],
    ['Verification Status', e(label(row.verification_status))],
  ];
}
export function explorerCard(ctx, key, row) {
  if (key === 'paper-explorer') return `<div class="record-meta">${e(row.id)} · ${format(row.year)} · ${e(label(row.publication_status))}</div>
    <h3>${ctx.link(row.id)}</h3><p class="english-title" lang="en">${e(row.title_en)}</p>
    ${paragraph([row.authors.slice(0, 4).join(', ') + (row.authors.length > 4 ? ' et al.' : ''), row.venue].filter(Boolean).join(' · '))}
    <div class="tags">${[row.importance, row.difficulty, row.evidence_type, label(row.open_access)].filter(Boolean).map(pill).join('')}</div>
    ${row.full_text_url ? `<p class="record-action">${external(row.full_text_url, '全文を開く ↗')}</p>` : ''}`;
  if (key === 'evidence-explorer') return `<div class="record-meta">${e(row.id)} · ${e(label(row.verification_status))}</div>
    <h3>${ctx.link(row.id)}</h3>${paragraph(row.finding_ja)}<p class="small">限界　${e(row.limitations_ja)}</p>
    ${details('独立した評価軸', fields(evidenceAxes(row)))}`;
  if (key === 'claim-explorer') return `<div class="record-meta">${e(row.id)} · ${e(statusName(row.status))}</div>
    <h3>${ctx.link(row.id)}</h3>${paragraph(row.assessment_ja)}`;
  if (key === 'timeline') return `<div class="record-meta">${e(row.period)} · ${row.tracks.map(x => pill(label(x))).join(' ')}</div>
    <h3>${e(row.summary_ja)}</h3>${paragraph(row.impact_ja)}${ctx.idList(row.paper_ids)}`;
  if (key === 'mathematics') return `<div class="record-meta">${e(row.id)} · ${e(row.difficulty)}</div>
    <h3>${ctx.link(row.id)}</h3>${paragraph(row.problem_ja)}`;
  return `<div class="record-meta">${e(row.id)}${row.difficulty ? ' · ' + e(row.difficulty) : ''}</div>
    <h3>${ctx.link(row.id)}</h3>${paragraph(row.goal_ja ?? row.definition_ja ?? row.next_step_ja)}
    ${key === 'labs' ? ctx.idList(row.equation_ids.slice(0, 2)) : ''}`;
}
export function explorer(ctx, key) {
  const spec = explorers[key];
  const rows = data[spec.dataset];
  const options = spec.facets.map(facet => {
    const values = [...new Set(rows.flatMap(row => valuesFor(facet, row)))];
    values.sort((a, b) => facet.key === 'year' ? Number(b)-Number(a) : a.localeCompare(b, 'ja', {numeric: true}));
    return `<details class="facet"><summary>${e(facet.label)}</summary>
      <fieldset><legend class="sr-only">${e(facet.label)}</legend>${values.map(value =>
        `<label><input type="checkbox" name="${facet.key}" value="${e(value)}"> <span>${e(facet.names?.(value) ?? value)}</span></label>`).join('')}</fieldset></details>`;
  }).join('');
  const items = rows.map(row => `<article class="record" data-entry="${e(row.id)}">${explorerCard(ctx, key, row)}</article>`);
  const records = spec.grouped ? [...new Set(rows.map(x => x.level))].sort((a,b) => a-b).map(level =>
    `<section class="level-group" id="level-${level}" data-level="${level}"><h2>段階 ${level}</h2><div class="records card-grid">${items.filter((_, i) =>
      rows[i].level === level).join('')}</div></section>`).join('') : items.join('');
  return `<section class="explorer" data-explorer="${key}" data-default-sort="${spec.sort ?? 'id'}" aria-label="${e(ctx.route.title_ja)}の検索">
    <form class="explorer-form" hidden><div class="search-row"><label>検索<input name="q" type="search" autocomplete="off" placeholder="${e(spec.placeholder)}"></label>
    ${spec.sort ? '<label>表示順<select name="sort"><option value="newest">年が新しい順</option><option value="oldest">年が早い順</option><option value="relevance">関連度順</option></select></label>' : ''}
    </div><div class="explorer-bar"><p class="result-count" role="status">${rows.length}件</p><button type="reset" class="quiet">検索条件を解除</button></div>
    ${spec.facets.length ? `<details class="filters"><summary>絞り込み</summary><div class="facets">${options}</div></details>` : ''}
    <div class="active-filters" role="group" aria-label="適用中の絞り込み"></div></form>
    <p class="notice explorer-error" hidden>検索を初期化できませんでした。<button type="button" data-retry>再試行</button>
      ${csvDatasets.includes(spec.dataset) ? `<a href="${ctx.root}data/${spec.dataset}.csv">CSVを開く</a>` : ''}</p>
    <p class="notice empty-results" hidden>条件に一致する結果はありません。検索語を短くするか、絞り込みを解除してください。</p>
    <div class="${spec.grouped ? 'level-groups' : 'records ' + (key === 'labs' || key === 'glossary' ? 'card-grid' : 'record-stream')}" data-results>${records}</div>
  </section>`;
}
export function searchIndex(key) {
  const spec = explorers[key];
  return data[spec.dataset].map(row => ({
    id: row.id, text: spec.search(row), title: nameOf(row) ?? row.summary_ja ?? row.id, year: row.year ?? row.sort_year ?? null,
    facets: Object.fromEntries(spec.facets.map(facet => [facet.key, valuesFor(facet, row)])),
  }));
}
const relationTypes = [...new Set(data.domain_relations.map(edge => edge.relation_type))];
const dash = ['', '12 5', '4 5', '14 4 3 4', '2 6', '10 3 2 3', '7 5 2 5'];
export function domainMap(ctx) {
  const nodes = data.domains.map((row, i) => {
    const radians = -Math.PI/2 + i * 2 * Math.PI / data.domains.length;
    return {...row, x: Math.round(400 + 320 * Math.cos(radians)), y: Math.round(220 + 165 * Math.sin(radians))};
  });
  const pos = new Map(nodes.map(row => [row.id, row]));
  const edges = data.domain_relations.map(edge => {
    const from = pos.get(edge.source_domain_id), to = pos.get(edge.target_domain_id);
    return `<line data-relation="${edge.relation_type}" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}"
      stroke-dasharray="${dash[relationTypes.indexOf(edge.relation_type)]}"><title>${e(label(edge.relation_type))} · ${e(edge.description_ja)}</title></line>`;
  }).join('');
  const points = nodes.map(node => `<a href="${ctx.root}${routeFor(node.id).path}" data-node="${node.id}" aria-label="${e(node.title_ja)}">
    <rect x="${node.x-48}" y="${node.y-22}" width="96" height="44" rx="8"></rect><text x="${node.x}" y="${node.y+5}" text-anchor="middle">${node.id}</text></a>`).join('');
  return section('領域のつながり', `<p>編集上の関係を線種で示します。文献間で確認した引用は論文詳細に掲載しています。</p>
    <div class="network" data-network><div class="map-side"><svg class="network-plot" viewBox="0 0 800 440" role="group" aria-label="研究領域ネットワーク">
    <g class="network-edges">${edges}</g><g>${points}</g></svg>
    <fieldset class="map-legend" hidden><legend>表示する関係</legend>${relationTypes.map((type, i) =>
      `<label><input type="checkbox" name="relation" value="${type}" checked>
      <svg viewBox="0 0 32 10" aria-hidden="true"><line x1="0" y1="5" x2="32" y2="5" stroke-dasharray="${dash[i]}"/></svg>
      ${e(label(type))}</label>`).join('')}</fieldset></div>
    <div class="node-side"><label class="map-choice" hidden>表示する領域<select>${nodes.map(row =>
      `<option value="${row.id}">${row.id} · ${e(row.title_ja)}</option>`).join('')}</select></label>
    ${nodes.map(row => `<article class="node-info" data-node-info="${row.id}"><h3>${ctx.link(row.id)}</h3>${paragraph(row.portal_note_ja)}</article>`).join('')}</div></div>
    ${details('領域間の関係を表で読む', table('研究領域間の編集上の関係', ['起点','接続先','種類','説明'],
      data.domain_relations.map(edge => [ctx.link(edge.source_domain_id), ctx.link(edge.target_domain_id),
        e(label(edge.relation_type)), e(edge.description_ja)]), 'data-relation-table'))}`, 'wide-section');
}
const comparisonFields = [
  ['problem_ja','課題'], ['objective_latex','目的関数'], ['state_representation_ja','状態表現'],
  ['generative_model_ja','生成モデル'], ['future_prediction_ja','未来予測'], ['uncertainty_ja','不確実性'],
  ['information_gain_ja','情報利得'], ['policy_selection_ja','方策選択'], ['learning_ja','学習'],
  ['complexity_ja','計算量'], ['evidence_ja','根拠'], ['similarity_ja','共通点'], ['difference_ja','相違点'],
  ['equivalence_conditions_ja','同値条件'], ['paper_ids','論文'],
];
function comparisons(ctx) {
  const rows = data.ai_comparisons;
  return section('AI手法の比較', `<div data-comparison><div class="comparison-controls" hidden>
    <label>比較する観点<select><option value="">全項目</option>${comparisonFields.map(([key, text]) => `<option value="${key}">${text}</option>`).join('')}</select></label>
    <details><summary>手法を選択（最大3件）</summary><fieldset><legend class="sr-only">比較する手法</legend>${rows.map(row =>
      `<label><input type="checkbox" value="${row.id}"> ${e(row.name_ja)}</label>`).join('')}</fieldset></details>
    <button type="button" class="quiet">全手法に戻す</button><p role="status"></p></div>
    <div class="records card-grid">${rows.map(row => details(`${row.name_ja} / ${row.name_en}`, fields(comparisonFields.map(([key, text]) =>
      [text, `<span data-comparison-field="${key}">${key === 'paper_ids' ? ctx.idList(row[key]) :
        (key === 'objective_latex' ? math(row[key].replaceAll('\\\\','\\'), true, ctx.route.id) : format(row[key]))}</span>`])),
      `class="record compare-method" data-method="${row.id}"`)).join('')}</div></div>`, 'wide-section');
}

export function labComponent(ctx, key) {
  const row = recordFor(key);
  return `<section class="lab-shell" data-lab="${row.id}" aria-label="実験操作">
    <h2>実験する</h2>
    <div class="lab-layout"><form class="lab-form" novalidate hidden>
      <div class="lab-mode"></div><div class="lab-inputs"></div><div class="lab-actions"></div>
      <a class="lab-jump" href="#lab-result">結果へ移動 ↓</a></form>
      <div class="lab-output" id="lab-result" tabindex="-1"><p class="lab-status" role="status">実験の読み込み中</p>
        <div class="lab-error notice" role="alert" hidden></div><div class="lab-view"></div></div></div>
    <noscript><p>実験操作にはJavaScriptが必要です。下の解説、数式、参考文献は引き続き閲覧できます。</p></noscript></section>`;
}

export function renderWidget(ctx, id) {
  if (ctx.seenWidgets.has(id)) return '';
  ctx.seenWidgets.add(id);
  if (!Object.hasOwn(widgets, id)) throw new Error(`Unknown widget ${id}`);
  if (id.startsWith('lab-')) return labComponent(ctx, id);
  if (id === 'equation-groups') return explorer(ctx, 'mathematics');
  if (Object.hasOwn(explorers, id)) return explorer(ctx, id);
  switch (id) {
    case 'counts': return countsBlock(ctx);
    case 'reading-paths': return section('目的別の読書経路', articleList(data.reading_paths, row =>
      `<article class="record"><div class="record-meta">${e(row.difficulty)}</div><h3>${e(row.title_ja)}</h3>
      <p>${e(row.prerequisites_ja)}</p><ol>${row.page_ids.map(id => `<li>${ctx.link(id)}</li>`).join('')}</ol>
      ${details('対応する論文・式・Lab', ctx.idList([...row.paper_ids, ...row.equation_ids, ...row.lab_ids]))}</article>`,
      'card-grid'), 'wide-section');
    case 'domains': return section('研究領域を見渡す', cards(ctx, data.domains, row => row.portal_note_ja), 'wide-section');
    case 'featured-labs': return section('Interactive Labs', cards(ctx, widgets[id].ids.map(recordFor).filter(Boolean),
      row => row.goal_ja, row => row.difficulty) + `<p>${ctx.link('labs', 'すべてのLabを見る →')}</p>`, 'wide-section');
    case 'subdomains': return section('脳と認知の研究テーマ', cards(ctx, data.subdomains, row => row.title_en), 'wide-section');
    case 'ai-comparisons': return comparisons(ctx);
    case 'robot-studies': return table('ロボット実験の条件', ['機体', '環境・研究種別', '課題', '論文・Evidence'],
      data.robots.map(row => [e(row.platform), e(row.environment), e(row.task_ja), ctx.idList([...row.paper_ids, ...row.evidence_ids])]));
    case 'data-downloads': return section('公開データ', `<p>研究基準日 ${siteConfig.research_cutoff} · 公開版 ${version}</p>
      <p>確認範囲と出典を各レコードに掲載しています。出典論文や図版の利用条件は各提供元に従ってください。</p>` +
      table('ダウンロードできるデータ', ['データセット','件数','JSON','CSV'], Object.entries(counts).map(([key, count]) =>
        [e(key), count, `<a href="${ctx.root}data/${key}.json" aria-label="${key}をJSONで取得">JSON</a>`,
          csvDatasets.includes(key) ? `<a href="${ctx.root}data/${key}.csv" aria-label="${key}をCSVで取得">CSV</a>` : '—'])) +
      paragraph('研究データはStep 1〜4の編集成果です。再配布条件は配布元で確認してください。'), 'wide-section');
    case 'changelog': return section('更新履歴', paragraph('v1.0.0 · Static HTML、検索・根拠の相互参照、ブラウザで動く初版Labを公開用に整備。') +
      `<p>${ctx.link('technical-notes', '原論文・実験の確認範囲')}</p>`);
    default: throw new Error(`No renderer for widget ${id}`);
  }
}

export function resources(ctx, row) {
  const urls = [...new Set(row.source_urls ?? [])];
  return urls.length ? list(urls.map(url => external(url, new URL(url).hostname + new URL(url).pathname))) : '';
}
export const articleName = (ctx, id) => ctx.link(id, nameOf(recordFor(id)) ?? routeFor(id).title_ja);
