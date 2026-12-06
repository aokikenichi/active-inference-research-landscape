import {Marked} from '../src/vendor/marked/marked.esm.js';
import katex from '../src/vendor/katex/katex.mjs';
import {figures, json, nameOf, recordFor, routeFor} from './site-data.mjs';

export const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
export const rootFor = path => {
  const depth = path === './' ? 0 : path.split('/').filter(Boolean).length;
  return depth ? '../'.repeat(depth) : './';
};
export const section = (title, body, extra = '') => body ? `<section class="section ${extra}"><h2>${escape(title)}</h2>${body}</section>` : '';
export const paragraph = value => value ? `<p>${escape(value)}</p>` : '';
export const paragraphs = values => values.map(paragraph).join('');
export const pill = value => `<span class="pill">${escape(value)}</span>`;
export const list = items => items.length ? `<ul class="link-list">${items.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
export const details = (title, content, extra = '') => `<details ${extra}><summary>${escape(title)}</summary>${content}</details>`;
export const format = value => value === null || value === undefined || value === '' ?
  '未確認' : escape(value);
export const external = (url, title) => {
  const uri = new URL(url);
  if (!['https:', 'http:'].includes(uri.protocol)) throw new Error(`Unexpected external URL: ${url}`);
  return `<a href="${escape(uri.href)}">${escape(title)}</a>`;
};
export const table = (title, headings, rows, extra = '') => `<div class="table-scroll" tabindex="0" role="region" aria-label="${escape(title)}"><table ${extra}><caption>${escape(title)}</caption>
<thead><tr>${headings.map(h => `<th scope="col">${escape(h)}</th>`).join('')}</tr></thead>
<tbody>${rows.map(row => `<tr>${row.map((value, index) => index ? `<td>${value}</td>` : `<th scope="row">${value}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const fields = items => `<dl class="fields">${items.map(([key, value]) =>
  `<div><dt>${escape(key)}</dt><dd>${value ?? '未確認'}</dd></div>`).join('')}</dl>`;
export const articleList = (items, render, css = '') =>
  `<div class="records ${css}">${items.map(render).join('')}</div>`;
export const mathLog = [];
export function math(tex, display, page) {
  try {
    const html = katex.renderToString(tex, {displayMode: display, throwOnError: true,
      trust: false, strict: 'ignore', maxExpand: 1000, maxSize: 30, output: 'htmlAndMathml'});
    mathLog.push({page, display, pass: true});
    return display ? `<div class="math-scroll" tabindex="0" role="region" aria-label="数式（横にスクロールできます）">${html}</div>` : html;
  } catch (error) {
    mathLog.push({page, display, pass: false, tex, error: error.message});
    return `<code class="katex-error">${escape(tex)}</code>`;
  }
}

const figureMap = new Map(figures.map(x => [x.id, x]));
export function createContext(route) {
  const root = rootFor(route.path);
  const seenFigures = new Set();
  const seenWidgets = new Set();
  const headings = [];
  function link(id, text, extra = '') {
    const next = routeFor(id);
    if (!next) throw new Error(`${route.id}: unresolvable route ${id}`);
    return `<a href="${root}${next.path === './' ? '' : escape(next.path)}"${extra ? ' ' + extra : ''}>${escape(text ?? nameOf(recordFor(next.id)) ?? next.title_ja)}</a>`;
  }
  function idList(ids, {showId = false} = {}) {
    if (!ids?.length) return '';
    return list([...new Set(ids)].map(id => {
      const display = nameOf(recordFor(id)) ?? id;
      return routeFor(id) ? link(id, showId ? `${id} · ${display}` : undefined) : escape(display);
    }));
  }
  function figure(id) {
    const entry = figureMap.get(id.toUpperCase());
    if (!entry) throw new Error(`${route.id}: missing figure ${id}`);
    if (seenFigures.has(id)) return '';
    seenFigures.add(id);
    const drawing = json(entry.drawing_data_path);
    const figureId = entry.id.toLowerCase();
    const edgeText = drawing.edges.map(edge => {
      const title = key => drawing.labels.find(item => item.id === key)?.title ?? key;
      return `${title(edge.source)} → ${title(edge.target)}（${edge.label_ja}）`;
    });
    const alternative = paragraphs([entry.relationship_ja, entry.caution_ja]) +
      list(drawing.labels.map(item => escape(item.title + (item.detail ? ' · ' + item.detail : '')))) +
      list(edgeText.map(escape)) + idList(entry.paper_ids);
    return `<figure class="manuscript-figure" id="${figureId}">
      <img src="${root}assets/figures/${entry.id}.svg" alt="${escape(entry.alt_ja)}" decoding="async">
      <figcaption><span class="figure-ref">${entry.id}</span> ${escape(entry.caption_ja)}</figcaption>
      ${details('図の説明と出典', alternative)}</figure>`;
  }
  return {root, route, link, idList, figure, seenFigures, seenWidgets, headings};
}

export function markdown(ctx, source, renderWidget) {
  // Escape raw HTML at the Markdown boundary. Only code-owned renderers emit markup.
  const marked = new Marked({
    gfm: true,
    renderer: {
      html: token => escape(token.text),
      heading(token) {
        const id = `section-${ctx.headings.length + 1}`;
        if (token.depth === 2) ctx.headings.push({id, text: token.text});
        const depth = Math.max(2, token.depth);
        return `<h${depth}${token.depth === 2 ? ` id="${id}"` : ''}>${this.parser.parseInline(token.tokens)}</h${depth}>`;
      },
      table(token) {
        const title = `${ctx.headings.at(-1)?.text ?? ctx.route.title_ja}の比較表`;
        const headings = token.header.map(x => x.text);
        const rows = token.rows.map(row => row.map(x => this.parser.parseInline(x.tokens)));
        return table(title, headings, rows);
      },
      link(token) {
        const uri = new URL(token.href);
        if (!['https:', 'http:'].includes(uri.protocol)) throw new Error('Unsupported manuscript link ' + token.href);
        return `<a href="${escape(uri.href)}">${this.parser.parseInline(token.tokens)}</a>`;
      },
    },
  });
  marked.use({extensions: [
    {
      name: 'portalBlock', level: 'block',
      tokenizer(src) {
        const match = /^\{\{(figure|widget):([\w-]+)\}\}[ \t]*(?:\n|$)/.exec(src);
        if (match) return {type: 'portalBlock', raw: match[0], kind: match[1], id: match[2]};
      },
      renderer(token) {
        return token.kind === 'figure' ? ctx.figure(token.id) : renderWidget(ctx, token.id);
      },
    },
    {
      name: 'displayFormula', level: 'block',
      tokenizer(src) {
        const match = /^\$\$[ \t]*\n([\s\S]+?)\n\$\$[ \t]*(?:\n|$)/.exec(src);
        if (match) return {type: 'displayFormula', raw: match[0], formula: match[1]};
      },
      renderer: token => math(token.formula, true, ctx.route.id),
    },
    {
      name: 'inlineFormula', level: 'inline',
      start: src => src.indexOf('$'),
      tokenizer(src) {
        const match = /^\$([^$\n]+)\$/.exec(src);
        if (match) return {type: 'inlineFormula', raw: match[0], formula: match[1]};
      },
      renderer: token => math(token.formula, false, ctx.route.id),
    },
    {
      name: 'portalLink', level: 'inline',
      start: src => src.indexOf('[['),
      tokenizer(src) {
        const match = /^\[\[([\w-]+)\]\]/.exec(src);
        if (match) return {type: 'portalLink', raw: match[0], id: match[1]};
      },
      renderer: token => ctx.link(token.id),
    },
  ]});
  // The source also uses a widget once immediately after a prose sentence.
  return marked.parse(source.replace(/([^\n])(?=\{\{(?:figure|widget):)/g, '$1\n\n'));
}
