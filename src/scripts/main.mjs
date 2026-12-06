import {initExplorer} from './explorer.mjs';

for (const explorer of document.querySelectorAll('[data-explorer]')) initExplorer(explorer);
for (const network of document.querySelectorAll('[data-network]')) {
  const select = network.querySelector('select');
  const legend = network.querySelector('fieldset');
  const nodes = [...network.querySelectorAll('[data-node]')];
  const info = [...network.querySelectorAll('[data-node-info]')];
  const show = id => {
    select.value = id;
    for (const node of nodes) {
      if (node.dataset.node === id) node.setAttribute('aria-current','true');
      else node.removeAttribute('aria-current');
    }
    for (const card of info) card.hidden = card.dataset.nodeInfo !== id;
  };
  network.querySelector('.map-choice').hidden = false;
  legend.hidden = false;
  select.addEventListener('change', () => show(select.value));
  nodes.forEach(node => node.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(node.dataset.node);
  }));
  legend.addEventListener('change', event => {
    for (const line of network.querySelectorAll('[data-relation]')) {
      if (line.dataset.relation === event.target.value) line.style.display = event.target.checked ? '' : 'none';
    }
  });
  if (nodes.length) show(nodes[0].dataset.node);
}

for (const section of document.querySelectorAll('[data-edge-filter]')) {
  const select = section.querySelector('select');
  select.closest('label').hidden = false;
  select.addEventListener('change', () => {
    for (const edge of section.querySelectorAll('[data-type]')) edge.hidden = select.value !== '' && edge.dataset.type !== select.value;
  });
}
for (const area of document.querySelectorAll('[data-comparison]')) {
  const controls = area.querySelector('.comparison-controls');
  const methods = [...area.querySelectorAll('[data-method]')];
  const boxes = [...controls.querySelectorAll('input')];
  const select = controls.querySelector('select');
  const status = controls.querySelector('[role=status]');
  const paint = (open = false) => {
    const picked = boxes.filter(box => box.checked);
    boxes.forEach(box => box.disabled = !box.checked && picked.length === 3);
    for (const method of methods) {
      method.hidden = picked.length > 0 && !picked.some(box => box.value === method.dataset.method);
      if (!method.hidden && open && (picked.length || select.value)) method.open = true;
      for (const field of method.querySelectorAll('[data-comparison-field]')) {
        field.closest('dl > div').hidden = select.value !== '' && field.dataset.comparisonField !== select.value;
      }
    }
    status.textContent = `${picked.length || methods.length}手法を表示`;
  };
  controls.addEventListener('change', () => paint(true));
  controls.querySelector('button').addEventListener('click', () => {
    boxes.forEach(box => box.checked = false);
    select.value = '';
    methods.forEach(method => method.open = false);
    paint();
  });
  controls.hidden = false;
  paint();
}
for (const button of document.querySelectorAll('[data-copy]')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    const parent = button.closest('details');
    try {
      await navigator.clipboard.writeText(parent.querySelector('code').textContent);
      parent.querySelector('[role=status]').textContent = ' コピーしました。';
    } catch {
      parent.querySelector('[role=status]').textContent = ' ソースを選択してコピーできます。';
    }
  });
}
const lab = document.querySelector('[data-lab]');
if (lab) import('./labs/ui.mjs').then(module => module.initLab(lab)).catch(() => {
  lab.querySelector('.lab-status').textContent = '実験を読み込めませんでした。ページを再読み込みしてください。';
});
