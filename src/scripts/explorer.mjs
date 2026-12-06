export function normalizeQuery(value) {
  // Strip combining marks only from Latin characters. Japanese dakuten stays distinct.
  return value.normalize('NFKC').toLowerCase().normalize('NFD')
    .replace(/(\p{Script=Latin})\p{Mark}+/gu, '$1').normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function queryParams(query, sort, defaults, checkboxes) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (sort && sort !== defaults) params.set('sort', sort);
  for (const box of checkboxes) if (box.checked) params.append(box.name, box.value);
  return params;
}
export async function initExplorer(root) {
  const form = root.querySelector('form');
  const error = root.querySelector('.explorer-error');
  const view = root.querySelector('[data-results]');
  const bind = async () => {
    error.hidden = true;
    try {
      const response = await fetch(new URL('../search/' + root.dataset.explorer + '.json', import.meta.url));
      if (!response.ok) throw new Error('Index status ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Invalid index');
      attach(data);
      form.hidden = false;
    } catch {
      error.hidden = false;
    }
  };
  root.querySelector('[data-retry]').addEventListener('click', bind);
  function attach(data) {
    const entries = new Map([...view.querySelectorAll('[data-entry]')].map(x => [x.dataset.entry, x]));
    if (data.length !== entries.size || data.some(row => !entries.has(row.id))) throw new Error('Incomplete index');
    const index = data.map(row => ({...row, text: normalizeQuery(row.text), title: normalizeQuery(row.title),
      key: normalizeQuery(row.id), element: entries.get(row.id), group: entries.get(row.id).parentElement}));
    const boxes = [...form.querySelectorAll('input[type=checkbox]')];
    const q = form.elements.q;
    const sort = form.elements.sort;
    const defaults = root.dataset.defaultSort;
    const resultCount = form.querySelector('.result-count');
    const active = form.querySelector('.active-filters');
    const empty = root.querySelector('.empty-results');
    const filters = form.querySelector('.filters');
    let timer;
    let search = '';
    const write = mode => {
      const url = new URL(location.href);
      url.search = queryParams(q.value, sort?.value, defaults, boxes).toString();
      if (url.href !== location.href) history[mode + 'State'](null, '', url);
    };
    const restore = () => {
      clearTimeout(timer);
      const params = new URLSearchParams(location.search);
      q.value = params.get('q') ?? '';
      if (sort) sort.value = [...sort.options].some(x => x.value === params.get('sort')) ? params.get('sort') : defaults;
      for (const box of boxes) {
        box.checked = params.getAll(box.name).includes(box.value);
        if (box.checked) {
          box.closest('details').open = true;
          filters.open = true;
        }
      }
      search = normalizeQuery(q.value);
      write('replace');
      paint();
    };
    function paint() {
      const words = search ? search.split(' ') : [];
      const facets = new Map();
      for (const box of boxes.filter(x => x.checked)) {
        if (!facets.has(box.name)) facets.set(box.name, []);
        facets.get(box.name).push(box.value);
      }
      const hits = index.filter(row => words.every(word => row.text.includes(word)) &&
        [...facets].every(([name, values]) => values.some(value => row.facets[name]?.includes(value))));
      const score = row => Number(row.key === search) * 4 + Number(row.title.startsWith(search)) * 2 +
        Number(row.text.startsWith(search));
      const order = sort?.value ?? defaults;
      if (order === 'relevance') hits.sort((a,b) => score(b)-score(a) || a.id.localeCompare(b.id));
      if (order === 'newest' || order === 'oldest') {
        const sign = order === 'newest' ? -1 : 1;
        hits.sort((a,b) => Number(a.year === null)-Number(b.year === null) ||
          sign * ((a.year ?? 0)-(b.year ?? 0)) || a.id.localeCompare(b.id));
      }
      const visible = new Set(hits.map(x => x.id));
      for (const row of index) row.element.hidden = !visible.has(row.id);
      for (const row of hits) row.group.append(row.element);
      for (const group of view.querySelectorAll('[data-level]')) group.hidden = !group.querySelector('[data-entry]:not([hidden])');
      resultCount.textContent = `${hits.length}件 / ${index.length}件`;
      empty.hidden = hits.length > 0;
      active.replaceChildren(...boxes.filter(box => box.checked).map(box => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'quiet';
        chip.textContent = box.labels[0].textContent.trim() + ' ×';
        chip.setAttribute('aria-label', box.labels[0].textContent.trim() + 'の絞り込みを解除');
        chip.addEventListener('click', () => {
          box.checked = false;
          update('push');
          box.focus();
        });
        return chip;
      }));
    }
    const update = mode => {
      clearTimeout(timer);
      search = normalizeQuery(q.value);
      write(mode);
      paint();
    };
    q.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => update('replace'), 180);
    });
    form.addEventListener('change', event => {
      if (event.target !== q) update('push');
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      update('replace');
    });
    form.addEventListener('reset', event => {
      event.preventDefault();
      q.value = '';
      if (sort) sort.value = defaults;
      boxes.forEach(x => x.checked = false);
      update('push');
      q.focus();
    });
    window.addEventListener('popstate', restore);
    restore();
  }
  await bind();
}
