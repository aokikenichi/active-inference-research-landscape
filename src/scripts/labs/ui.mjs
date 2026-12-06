import {bayesianView, freeEnergyView, uncertainty} from './inference.mjs';
import {advanceMaze, policies, rlPolicies, scoreMaze, startMaze, tensors} from './maze.mjs';
import {random} from './probability.mjs';
import {queries, ruleInformation, ruleModel, rulePrior, ruleResult, rules, ruleStep, seededRuleStreams} from './search-models.mjs';
import {bayesView, energyView, mazeView, planningView, rlExpected, rlTrialView, ruleView, uncertaintyView} from './views.mjs';

const load = async uri => {
  const response = await fetch(new URL(uri, import.meta.url));
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
};
const modeOptions = {
  'LAB-01': ['厳密事後','近似と比較'], 'LAB-02': ['VFE','EFE'], 'LAB-04': ['既知モデル・期待値','試行とQ学習'],
  'LAB-05': ['状態','パラメータ','構造'],
};
const sourceLabels = {inspect:'調べる（inspect）',calibrate:'較正する（calibrate）',probe_rule:'規則を探る（probe_rule）'};
const kinds = ['state','parameter','structure'];
const colorOptions = [[0,'赤 0'],[1,'緑 1'],[2,'青 2']];
const stepControls = {
  'LAB-03': [['start','開始'],['step','1段進める'],['finish','結果を表示']],
  'LAB-04': [['run','実行'],['cancel','キャンセル']],
  'LAB-05': [['draw','観測を抽出']],
  'LAB-06': [['start','開始'],['step','次の質問'],['finish','続けて実行'],['stop','観測を終了']],
  'LAB-07': [['run','実行'],['cancel','キャンセル'],['csv','結果CSVを保存']],
};
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function createSelect(parent,name,label,options) {
  const node = make('select',{name});
  for (const [value,text] of options) node.append(make('option',{value:String(value),textContent:text}));
  const container = make('label',{textContent:label});
  container.append(node);
  parent.append(container);
  return container;
}
function radios(parent, name, legend, options) {
  const field = make('fieldset',{className:'segmented'});
  field.append(make('legend',{textContent:legend,className:'sr-only'}));
  for (const [value,text] of options) {
    const label = make('label');
    label.append(make('input',{type:'radio',name,value:String(value),defaultChecked:field.children.length===1}),document.createTextNode(text));
    field.append(label);
  }
  parent.append(field);
}

export async function initLab(root) {
  const id = root.dataset.lab;
  const [contracts, models] = await Promise.all([load('../../../data/labs.json'),load('../../lab-models.json')]);
  const definition = contracts.find(row=>row.id===id);
  if (!definition) throw new Error('Missing Lab contract ' + id);
  const modeField = root.querySelector('.lab-mode');
  const inputsField = root.querySelector('.lab-inputs');
  const actions = root.querySelector('.lab-actions');
  const form = root.querySelector('form');
  const view = root.querySelector('.lab-view');
  const status = root.querySelector('.lab-status');
  const error = root.querySelector('.lab-error');
  let worker = null;
  let maze = null;
  let reasoning = null;
  let trial = null;
  let search = null;
  let elapsed = null;
  let sensorValues;
  let observation = 1;
  let sensorDraw;
  const fields = new Map();
  const buttons = new Map();
  const setStatus = value => status.textContent = value;
  function showError(value) {
    error.textContent = value;
    error.hidden = !value;
  }

  if (modeOptions[id]) radios(modeField,'mode','表示切替',modeOptions[id].map((name,i)=>[i,name]));
  if (['LAB-01','LAB-02'].includes(id)) radios(modeField,'observation','観測',[['R','右（R）'],['L','左（L）']]);
  if (id === 'LAB-02') {
    createSelect(modeField,'target','EFEの目標事後',[['matched','予測事後と整合'],['mismatch','別の目標事後']]);
    createSelect(modeField,'risk','リスクの表示',[['outcome','結果リスク'],['state','状態リスク']]);
    form.elements.mode.value = '1';
  }
  if (id === 'LAB-03') createSelect(modeField,'policy','実行する方策',[['sample','方策確率から抽出'],
    ...policies.map(([name])=>[name,name])]);
  if (id === 'LAB-05') {
    createSelect(modeField,'sensor','使用するセンサー',Object.entries(sourceLabels));
    radios(modeField,'obs','観測を固定',[['1','観測 1'],['0','観測 0']]);
  }
  if (id === 'LAB-06') {
    createSelect(modeField,'truth','真の規則の条件',[['known','候補内'],['outside','候補外']]);
    createSelect(modeField,'selection','質問の選び方',[['max_ig','情報利得最大'],['manual','手動'],['random','ランダム']]);
    createSelect(modeField,'sequence','応答サンプル',[['seed','シードで抽出'],['fixed','固定値 0.5（候補外の再現例）']]);
    const manual = make('div',{className:'query-colors'});
    for (const name of ['左の球','中央の球','右の球','回答する色']) createSelect(manual,`ball${manual.children.length}`,name,colorOptions);
    modeField.append(manual);
  }
  if (id === 'LAB-07') createSelect(modeField,'preset','モデルの設定',[['regular','標準の2状態モデル'],['positive','近似差が出る例']]);

  let controls = definition.control_contract;
  if (id === 'LAB-02') controls = [...controls, ...contracts.find(row=>row.id==='LAB-01').control_contract];
  if (id === 'LAB-06') controls = [...controls, {key:'rule_id',label_ja:'候補内の真の規則ID',default:7,minimum:0,maximum:26,step:1}];
  if (['LAB-03','LAB-04','LAB-05','LAB-06'].includes(id)) controls = [...controls,
    {key:'seed',label_ja:'乱数シード',default:definition.launch_seed,minimum:0,maximum:4294967295,step:1}];
  for (const spec of controls) {
    const {key,label_ja,default: initial,minimum,maximum,step} = spec;
    const label = make('label',{textContent:label_ja});
    const input = make('input',{name:key,type:'number',min:String(minimum),max:String(maximum),
      step:String(step),defaultValue:String(initial),required:true,inputMode:'decimal'});
    label.append(input);
    inputsField.append(label);
    fields.set(key,{spec,input,label,value:initial});
  }
  for (const [key,text] of [...(stepControls[id] ?? []),['reset','リセット']]) {
    const button = make('button',{type:'button',textContent:text,className:key==='reset'?'quiet':''});
    button.dataset.action = key;
    actions.append(button);
    buttons.set(key,button);
  }
  const readMode = name => form.elements[name]?.value;
  const mode = () => Number(readMode('mode') ?? 0);
  let previousMode = mode();
  const setValue = (key,value) => {
    const field = fields.get(key);
    field.value = value;
    field.input.value = String(value);
    field.input.removeAttribute('aria-invalid');
  };
  const config = () => Object.fromEntries([...fields].map(([key,field])=>[key,field.value]));
  const showField = (key,visible) => {
    const field = fields.get(key);
    field.label.hidden = !visible;
    field.input.disabled = !visible;
  };
  const showMode = (key,visible) => {
    const input = form.elements[key];
    const node = input instanceof RadioNodeList ? input[0].closest('fieldset') : input.closest('label');
    node.hidden = !visible;
  };
  function showControls() {
    if (id === 'LAB-01') showField('q_right',mode()===1);
    if (id === 'LAB-02') {
      showMode('observation',mode()===0);
      showMode('target',mode()===1);
      showMode('risk',mode()===1);
      for (const key of ['prior_r','noise','q_right']) showField(key,mode()===0);
      showField('policy_state_r',mode()===1);
    }
    if (id === 'LAB-04') {
      for (const key of ['alpha','epsilon','episodes','runs','seed']) showField(key,mode()===1);
      buttons.get('run').hidden = mode()===0;
      buttons.get('cancel').hidden = mode()===0;
    }
    if (id === 'LAB-05') {
      showField('reliability',mode()!==1);
      showField('alpha',mode()===1);
      showField('beta',mode()===1);
    }
    if (id === 'LAB-06') {
      showField('rule_id',readMode('truth')==='known');
      root.querySelector('.query-colors').hidden = readMode('selection')!=='manual';
    }
    if (id === 'LAB-07') {
      const action = fields.get('action_n').input;
      action.disabled = readMode('preset')==='positive';
    }
    if (buttons.has('cancel')) {
      buttons.get('cancel').disabled = !worker;
      buttons.get('run').disabled = Boolean(worker);
    }
    if (id === 'LAB-03') {
      buttons.get('step').disabled = !maze || maze.step===2;
      buttons.get('finish').disabled = !maze || maze.step===2;
    }
    if (id === 'LAB-06') {
      for (const key of ['step','finish','stop']) buttons.get(key).disabled = !reasoning || reasoning.completed;
    }
    if (id === 'LAB-07') buttons.get('csv').disabled = !search;
  }
  function validate() {
    const invalid = [];
    for (const field of fields.values()) {
      if (field.input.disabled) continue;
      if (!field.input.validity.valid || !Number.isFinite(field.input.valueAsNumber)) {
        field.input.setAttribute('aria-invalid','true');
        invalid.push(`${field.spec.label_ja}（${field.spec.minimum}〜${field.spec.maximum}、刻み ${field.spec.step}）`);
      } else field.input.removeAttribute('aria-invalid');
    }
    if (invalid.length) {
      showError(`入力を確認してください。直前の有効な設定を保持しています。 ${invalid.join('、')}`);
      return false;
    }
    for (const field of fields.values()) if (!field.input.disabled) field.value = field.input.valueAsNumber;
    showError('');
    return true;
  }
  function terminate() {
    if (worker) worker.terminate();
    worker = null;
  }
  function ready(text='準備完了 · 入力を変更できます') {
    terminate();
    maze = reasoning = trial = search = elapsed = null;
    setStatus(text);
  }
  function chooseSensor() {
    const {state,parameter,structure} = sensorValues[readMode('sensor')];
    setValue('reliability',mode()===2 ? structure : state);
    setValue('alpha',parameter[0]);
    setValue('beta',parameter[1]);
  }
  function setupSensors() {
    sensorValues = Object.fromEntries(Object.entries(models.sensors.sensors).map(([key,sensor])=>[key,
      {state:sensor.state_channel[0][0],structure:sensor.structure_channel[0][0],parameter:[...sensor.beta]}]));
    sensorDraw = random(fields.get('seed').value);
    observation = 1;
    chooseSensor();
  }
  function uncertaintyOutput(input) {
    const kind = kinds[mode()];
    const sensor = readMode('sensor');
    const observed = sensorValues[sensor];
    const result = uncertainty({reliability:kind==='structure'?observed.structure:observed.state,
      alpha:observed.parameter[0],beta:observed.parameter[1],observation});
    const matrix = Object.entries(sensorValues).map(([key,value])=>[
      sourceLabels[key],
      uncertainty({reliability:value.state,alpha:1,beta:1,observation}).categorical_information_nats,
      uncertainty({reliability:.5,alpha:value.parameter[0],beta:value.parameter[1],observation}).beta_information_nats,
      uncertainty({reliability:value.structure,alpha:1,beta:1,observation}).categorical_information_nats,
    ]);
    const best = Object.keys(sensorValues)[matrix.reduce((best,row,i)=>row[mode()+1]>matrix[best][mode()+1]?i:best,0)];
    return uncertaintyView({kind,sourceLabels,sensor,input,result,matrix,best,observation});
  }
  function show() {
    showControls();
    const input = config();
    if (id === 'LAB-01' || (id==='LAB-02' && mode()===0)) {
      input.observation = readMode('observation');
      const result = bayesianView(input);
      if (result.error) {
        view.innerHTML = '<p>事後確率とVFEを計算できる観測を選んでください。</p>';
        showError('不可能観測です。この観測の予測確率が0です。設定を変更してください。');
        setStatus('観測を更新できませんでした');
        return;
      }
      view.innerHTML = bayesView(result,input,id==='LAB-02' || mode()===1);
    } else if (id === 'LAB-02') view.innerHTML = energyView(freeEnergyView({...models.efe,...input}),readMode('target'),readMode('risk'));
    else if (id === 'LAB-03') view.innerHTML = mazeView(scoreMaze(input),maze,input,tensors(input.reliability));
    else if (id === 'LAB-04') view.innerHTML = mode()===0 ? rlExpected(rlPolicies(input)) : rlTrialView(trial,input);
    else if (id === 'LAB-05') view.innerHTML = uncertaintyOutput(input);
    else if (id === 'LAB-06') {
      const belief = reasoning?.belief ?? rulePrior();
      const trueRule = readMode('truth')==='outside'?'outside':input.rule_id;
      const info = ruleInformation(ruleModel(input.error),belief,input.error);
      view.innerHTML = ruleView({rules,queries,belief,trace:reasoning?.trace??[],info,
        result:ruleResult(belief,trueRule,input.threshold),completed:reasoning?.completed,trueRule});
    } else view.innerHTML = planningView(search,elapsed,input);
  }
  function startWork(type,input) {
    terminate();
    const task = new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    worker = task;
    setStatus('計算中');
    task.onmessage = ({data}) => {
      if (worker !== task) return;
      terminate();
      if (data.error) {
        setStatus('計算エラー');
        showError(data.error);
      } else {
        if (type==='planning') {
          search = data.result;
          elapsed = data.elapsed;
        } else trial = data.result;
        setStatus('計算完了');
      }
      show();
    };
    task.onerror = event => {
      event.preventDefault();
      if (worker !== task) return;
      terminate();
      showError('計算を実行できませんでした。再度実行してください。');
      setStatus('計算エラー');
      showControls();
    };
    task.postMessage({type,input});
    showControls();
  }

  function advanceRule(input) {
    const truth = readMode('truth')==='outside'?'outside':input.rule_id;
    const {streams,channel,belief,trace} = reasoning;
    const mode = readMode('selection');
    const selection = mode==='random' ? Math.floor(streams.selection()*queries.length) : mode==='manual' ?
      [0,1,2,3].reduce((index,i)=>index*3+Number(readMode('ball'+i)),0) : 'max_ig';
    const row = ruleStep({channel,belief,error:input.error,true_rule:truth,selection,
      uniform:readMode('sequence')==='fixed'?.5:streams.observation()});
    reasoning.belief = row.posterior;
    trace.push(row);
    reasoning.completed = trace.length >= input.max_steps || ruleResult(row.posterior,truth,input.threshold).crossed;
  }
  function saveSearch(input) {
    const rows = [['kind','preset','actions','horizon','width','method','score_nats','evaluated','path'],
      ...['exact','beam'].map(key=>['browser_demo',readMode('preset'),input.action_n,input.horizon,input.width,
        key,search[key].score,search[key].evaluated,search[key].path.join(' ')])];
    const url = URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')+'\r\n'],{type:'text/csv'}));
    make('a',{href:url,download:'LAB-07-browser-demo.csv'}).click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function act(key) {
    if (key==='reset') {
      form.reset();
      if (id==='LAB-02') form.elements.mode.value='1';
      for (const field of fields.values()) setValue(field.spec.key,field.spec.default);
      if (id==='LAB-05') setupSensors();
      previousMode = mode();
      showError('');
      ready('既定値とシードにリセットしました');
      show();
      return;
    }
    if (key==='cancel') {
      terminate();
      setStatus('キャンセルしました。再実行できます。');
      showControls();
      return;
    }
    if (!validate()) return;
    const input = config();
    if (id==='LAB-03') {
      if (key==='start') maze = startMaze(input,scoreMaze(input),readMode('policy'));
      else {
        maze = advanceMaze(input,maze);
        if (key==='finish' && maze.step<2) maze = advanceMaze(input,maze);
      }
      setStatus(maze.step===2?'試行完了':'試行中');
    } else if (id==='LAB-04' && key==='run') {
      trial = null;
      startWork('trial',input);
    } else if (id==='LAB-05' && key==='draw') {
      const sensor = models.sensors.sensors[readMode('sensor')];
      const current = sensorValues[readMode('sensor')];
      if (mode()===1) observation = Number(sensorDraw()<sensor.true_parameter);
      else {
        const truth = mode()===0 ? models.sensors.true_state : models.sensors.true_structure;
        observation = sensorDraw()<(mode()===0 ? current.state : current.structure) ? truth : 1-truth;
      }
      form.elements.obs.value = String(observation);
      setStatus('選択したセンサーで観測を抽出しました');
    } else if (id==='LAB-06') {
      if (key==='start') reasoning = {channel:ruleModel(input.error),belief:rulePrior(),trace:[],
        streams:seededRuleStreams(input.seed),completed:false};
      else if (key==='stop') reasoning.completed = true;
      else if (key==='step') advanceRule(input);
      else while (!reasoning.completed) advanceRule(input);
      setStatus(reasoning.completed?'問い合わせ完了':'問い合わせ中');
    } else if (id==='LAB-07' && key==='run') {
      search = elapsed = null;
      const settings = readMode('preset')==='positive'?models.positive:models.planning;
      startWork('planning',{...settings,horizon:input.horizon,width:input.width,trans:settings.trans.slice(0,input.action_n)});
    } else if (id==='LAB-07' && key==='csv') saveSearch(input);
    show();
  }
  actions.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    try {
      act(button.dataset.action);
    } catch (issue) {
      showError(issue.message);
      setStatus('処理を停止しました。設定を確認して再開できます。');
      ready('処理を停止しました。設定を確認して再開できます。');
      showControls();
    }
  });

  function change(target) {
    const name = target.name;
    if (id==='LAB-05' && ['mode','sensor'].includes(name)) chooseSensor();
    if (id==='LAB-07' && name==='preset') {
      const preset = readMode('preset')==='positive' ? models.positive : null;
      setValue('action_n',preset?.trans.length ?? fields.get('action_n').spec.default);
      setValue('width',preset?.width ?? fields.get('width').spec.default);
      setValue('horizon',preset?.horizon ?? fields.get('horizon').spec.default);
    }
    showControls();
    if (!validate()) return;
    if (id==='LAB-05') {
      const updated = config();
      const entry = sensorValues[readMode('sensor')];
      if (name==='reliability' && mode()!==1) entry[kinds[mode()]] = updated.reliability;
      if (['alpha','beta'].includes(name) && mode()===1) entry.parameter = [updated.alpha,updated.beta];
      if (name==='obs') observation = Number(readMode('obs'));
      if (name==='seed') sensorDraw = random(updated.seed);
    }
    const preserveRules = id==='LAB-06' && (name==='selection' || name.startsWith('ball'));
    const preserveTrial = id==='LAB-04' && name==='mode';
    if (!preserveRules && !preserveTrial) ready('入力を更新しました');
    if (preserveTrial && previousMode!==mode() && worker) ready('計算を終了しました');
    previousMode = mode();
    show();
  }
  form.addEventListener('submit',event=>event.preventDefault());
  form.addEventListener('input',event=> {
    if (event.target.type==='number') change(event.target);
  });
  form.addEventListener('change',event=> {
    if (event.target.type!=='number') change(event.target);
  });
  if (id==='LAB-05') setupSensors();
  form.hidden = false;
  setStatus('準備完了 · 入力を変更できます');
  show();
}
