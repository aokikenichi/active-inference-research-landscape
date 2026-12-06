import {betaDensity} from './inference.mjs';

const labels = ['赤 0', '緑 1', '青 2'];
export const queryName = q => `${q.slice(0,3).map(i => labels[i]).join(' ・ ')} ／ 回答 ${labels[q[3]]}`;
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
export const num = value => value === null ? '—' : !Number.isFinite(value) ? '∞' :
  (Math.abs(value) < 1e-9 ? 0 : value).toLocaleString('ja-JP',{maximumFractionDigits:6});
const dataCell = value => typeof value === 'number' ? num(value) : escape(value);
const pct = value => num(value * 100) + '%';
export function values(entries) {
  return `<dl class="lab-metrics">${entries.map(([label,value]) =>
    `<div><dt>${escape(label)}</dt><dd>${dataCell(value)}</dd></div>`).join('')}</dl>`;
}
export function table(title, names, rows) {
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="${escape(title)}"><table>
    <caption>${escape(title)}</caption><thead><tr>${names.map(x => `<th scope="col">${escape(x)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr><th scope="row">${dataCell(row[0])}</th>${row.slice(1).map(x =>
    `<td${typeof x === 'number' ? ' class="numeric"' : ''}>${dataCell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function bars(rows,title) {
  const max = Math.max(1,...rows.map(([,value])=>value));
  return `<div role="group" aria-label="${escape(title)}">${rows.map(([name,value]) =>
    `<div class="chart-row"><span>${escape(name)}</span><meter aria-label="${escape(name)}" min="0" max="${max}" value="${Math.max(0,value)}"></meter>
    <span>${num(value)}</span></div>`).join('')}</div>`;
}
const disclosure = (title, content) => `<details><summary>${escape(title)}</summary>${content}</details>`;

export function bayesView(result,input,compare) {
  const dist = [['左',1-input.prior_r,result.posterior[0],result.likelihood[0]],
    ['右',input.prior_r,result.posterior[1],result.likelihood[1]]];
  return `<h3>観測 ${input.observation === 'R' ? '右（R）' : '左（L）'} の後の信念</h3>
    ${bars([['左',result.posterior[0]],['右',result.posterior[1]]],'事後確率')}
    ${table('事前・尤度・厳密事後', ['状態','事前','事後','尤度'],dist)}
    ${values([['事前エントロピー',result.entropy_prior],['事後エントロピー',result.entropy_posterior],
      ['厳密事後のVFE',result.exact.vfe], ...(compare ? [['比較用近似のVFE',result.trial_vfe ?? Infinity]] : [])])}
    ${compare && result.trial_vfe_status === 'infinite' ? '<p class="notice">厳密事後が確率0の状態に近似信念が質量を置くため、比較用のVFEは∞です。</p>' : ''}
    ${disclosure('VFEの内訳（nats）',table('厳密事後による分解',['項','値'],[
      ['複雑性（事前とのKL）',result.exact.complexity], ['負の正確度',result.exact.negative_accuracy],
      ['負の対数証拠',result.exact.negative_log_evidence], ['事後KLギャップ',result.exact.posterior_gap]]))}
    <p class="small">一回の観測の後にはエントロピーが大きくなる場合もあります。値の単位はnatsです。</p>`;
}

export function energyView(result,target,risk) {
  const terms = result[target];
  return `<h3>方策の期待自由エネルギー</h3>
    ${values([['予測観測 左',terms.outcome[0]],['予測観測 右',terms.outcome[1]],['EFE G',terms.efe],
      ['目標事後との期待KL',terms.posterior_gap]])}
    ${bars([[risk === 'state' ? '状態リスク' : '結果リスク',risk === 'state' ? result.risk_with_state_preference : terms.risk],
      ['曖昧性',terms.ambiguity]],'リスクと曖昧性')}
    ${table('同じGを二通りで読む（nats）',['項','符号付き','生の量'],[
      ['結果リスク',terms.risk,terms.risk],['曖昧性',terms.ambiguity,terms.ambiguity],
      ['認識的価値 −I',-terms.epistemic,terms.epistemic],['実用的費用 −E log C',-terms.pragmatic,terms.pragmatic],
      ['目標事後の補正',terms.posterior_gap,terms.posterior_gap]])}
    ${risk === 'state' ? values([['状態リスク',result.risk_with_state_preference],['この状態選好が誘導する結果リスク',result.induced_outcome_risk],
      ['状態から結果への期待KL差',result.state_to_outcome_gap]]) : ''}
    <p class="small">結果リスク＋曖昧性、または実用的費用−情報利得に、必要な場合は目標事後の補正を加えます。</p>
    ${disclosure('VFE・GFE・FEEFの一段例',table('それぞれのターゲットと結果（nats）',['量','ターゲット・意味','値'],[
      ['未来VFEの厳密平均','元の生成モデル／予測観測エントロピー',result.future_vfe_exact],
      ['GFE','遷移事前と選好で傾けた尤度',result.gfe_future_stage],
      ['FEEF','新しい状態事前・選好尤度の同時分布',result.feef_full_joint],
      ['同じターゲットでのEFE','FEEFと同じ目標同時分布',result.same_target_efe],
      ['FEEF（尤度共有）','状態選好と元の尤度の同時分布',result.feef_same_likelihood]]))}`;
}

export function mazeView(scores,state,input,matrix) {
  const trace = state ? [`選択方策 ${scores[state.policyIndex].policy}`, ...state.trace] : ['方策を選び、開始してください。'];
  const terminal = state?.step === 2;
  const markerX = terminal ? (state.choice ? 295 : 105) : 200;
  const markerY = terminal ? 44 : state?.step === 1 ? 112 : 176;
  const maze = `<svg class="maze" viewBox="0 0 400 212" role="img" aria-label="T字路。左L、右R、中央が手がかり、下が開始">
    <path d="M105 45H295M200 45V177" fill="none" stroke="#bac9d0" stroke-width="24" stroke-linecap="round"/>
    <text x="105" y="23" text-anchor="middle">左（L）</text><text x="295" y="23" text-anchor="middle">右（R）</text>
    <text x="218" y="118">手がかり</text><text x="223" y="182">開始</text>
    <circle cx="${markerX}" cy="${markerY}" r="10" fill="#075c56" stroke="white" stroke-width="2"/></svg>`;
  return `<h3>T字路の試行</h3>${maze}<p>${escape(trace.join(' → '))}</p>
    ${values([['左の信念',state?.belief?.[0] ?? 1-input.prior_r],['右の信念',state?.belief?.[1] ?? input.prior_r],
    ...(terminal ? [['真の側',state.side ? '右（R）' : '左（L）'],['得点',state.reward]] : [])])}
    ${bars(scores.map(row=>[row.policy,row.policy_posterior]),'方策確率')}
    ${table('6方策の期待値',['方策','期待得点','cue情報','全情報','G','方策確率'],
      scores.map(row=>[row.policy,row.reward,row.cue_information,row.total_information,row.efe,row.policy_posterior]))}
    ${disclosure('各方策で観測が分岐する条件',scores.map(row=>table(row.policy,
      ['観測','確率','更新した右信念','次の行動'],row.branches.map(branch=>
        [branch.outcome,branch.probability,branch.posterior.filter((_,i)=>i%2).reduce((a,b)=>a+b,0),branch.next_action]))).join(''))}
    ${disclosure('モデルのA・B行列と事前',table('A（行＝観測、列＝隠れ状態）',
      ['観測','開始L','開始R','中立L','中立R','cueL','cueR','成功L','成功R','失敗L','失敗R'],
      matrix.channel.map((row,i)=>[['開始','中立','cueL','cueR','成功','失敗'][i],...row])) +
      table('B（行＝状態、値＝遷移先状態。該当要素だけが1）',['状態','skip','cue','left','right'],
        matrix.transitions[0].map((_,s)=>[s,...matrix.transitions.map(transition=>transition.findIndex(row=>row[s]===1))])))}`;
}

export function rlExpected(result) {
  return `<h3>既知モデルで計算した期待値</h3><p>Bayes報酬、Bayes情報、能動推論は課題モデルと事前を使います。
    オンラインQはモデルや事前を受け取らず、選択した行動から得た観測・報酬で更新します。</p>
    ${values([['Bayes報酬',result.bayes_reward],['Bayes情報',result.bayes_info],
      ['能動推論',result.aif],['cueだけに情報加点',result.info_bonus_cue_only]])}
    ${table('共通方策集合の解析値',['方策','期待報酬','cue情報量','全情報量','EFE'],
      result.policies.map(row=>[row.id,row.return,row.cue_ig,row.total_ig,row.efe]))}`;
}
export function rlTrialView(result,input) {
  if (!result) return '<h3>試行とオンライン学習</h3><p>実行すると、各反復でQ表を初期化してシード付きの比較を行います。手がかりは取りに行った手法にだけ開示されます。</p>';
  const interval = metric => metric.interval === null ? num(metric.mean) :
    `${num(metric.mean)} ± ${num(metric.interval)}`;
  return `<h3>試行中の成績</h3><p>${input.runs}反復 × ${input.episodes}試行。各手法に共通の潜在条件。反復ごとの平均から、平均 ± 1.96標準誤差の参考区間を計算します。反復1では区間を表示しません。</p>
    ${table('試行の平均と95%正規近似区間',['手法','得点／回','成功割合','cue取得割合'],
      result.rows.map(row=>[row.model,...row.metrics.map(interval)]))}
    ${disclosure('最後の反復で得たQ表',table('Q値',['状態','選択0','選択1'],result.q.map((q,i)=>
      [['開始（skip／cue）','cueなし（L／R）','cue L（L／R）','cue R（L／R）'][i],...q])))}
    <p class="small">Greedyは右側事前の大きい側へ直行する基準です。Qの訓練中成績と固定方策の解析値は別の比較です。</p>`;
}

function betaPlot(prior, posterior) {
  const samples = Array.from({length:99},(_,index)=>(index+1)/100);
  const series = [prior,posterior].map(params=>samples.map(betaDensity(...params)));
  const ceiling = Math.max(...series.flat());
  const points = data => data.map((value,index)=>`${32+416*samples[index]},${139-111*value/ceiling}`).join(' ');
  return `<figure class="beta-plot"><svg viewBox="0 0 480 165" role="img" aria-label="Beta確率密度、破線が事前、実線が事後。パラメータ値は隣の表を参照">
    <path d="M32 20v119h416" fill="none" stroke="#42576a"/>
    <polyline points="${points(series[0])}" fill="none" stroke="#144b96" stroke-width="2.5" stroke-dasharray="6 5"/>
    <polyline points="${points(series[1])}" fill="none" stroke="#075c56" stroke-width="2.5"/>
    <text x="28" y="156" fill="#172738">0</text><text x="440" y="156" fill="#172738">1</text>
    </svg><figcaption>Beta確率密度 · 破線＝事前、実線＝事後。0と1の端点を除いた区間を表示。</figcaption></figure>`;
}

export function uncertaintyView({kind, sourceLabels, sensor, input, result, matrix, best, observation}) {
  const parameter = kind === 'parameter';
  const selected = parameter ? result.beta_information_nats : result.categorical_information_nats;
  const wording = {state:'状態の事後信念', parameter:'パラメータのBeta事後', structure:'候補構造の事後信念'};
  return `<h3>${wording[kind]}</h3><p>${sourceLabels[sensor]}の観測 ${observation}。選択中の未知量に対して一度更新した結果です。</p>
    ${parameter ? values([['Beta 事前',`${num(input.alpha)}, ${num(input.beta)}`],['Beta 事後',result.beta_posterior.map(num).join(', ')],
        ['予測平均',result.beta_predictive_mean],['事前集中度',input.alpha+input.beta]]) + betaPlot([input.alpha,input.beta],result.beta_posterior) :
      bars(result.categorical_posterior.map((value,i)=>[`${kind === 'state' ? '状態' : '構造'} ${i}`,value]),wording[kind])}
    ${values([['選択中の期待情報利得（nats）',selected],['この問いで最も情報的',sourceLabels[best]]])}
    ${table('センサー別の期待情報利得（nats）',['センサー','状態','パラメータ','構造'],matrix)}
    <p class="small">三つの列はそれぞれ異なる未知量に対する情報です。観測0/1を選ぶ操作では同じ事前から更新します。</p>`;
}

export function ruleView({rules,queries,belief,trace,info,result,completed,trueRule}) {
  const best = belief.map((value,i)=>[i,value]).sort((a,b)=>b[1]-a[1] || a[0]-b[0]);
  const most = info.map((value,i)=>[i,value]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,5);
  const current = trace.at(-1);
  return `<h3>候補規則の確信</h3>
    ${values([['質問数',trace.length],['最大事後確率',pct(result.confidence)],['最上位の候補','規則 '+result.choice],
      ...(completed ? [['停止理由',result.crossed?'閾値に到達':'問い合わせを終了'],
        ['真の設定',trueRule === 'outside'?'候補内には正解なし':'規則 '+trueRule],
        ['回復・誤確定',result.recovered?'正しい候補を回復':result.false_commit?'誤確定':'候補の確定なし']] : [])])}
    ${current ? `<p>直近の質問　${current.query.slice(0,3).map(i=>`<span class="ball ball-${i}">${i}</span>`).join('')}
      回答 <span class="ball ball-${current.query[3]}">${current.query[3]}</span> → ${current.yes?'はい':'いいえ'}</p>` : ''}
    ${bars(best.slice(0,5).map(([id,p])=>['規則 '+id,p]),'上位5候補の事後確率（0から1）')}
    ${table('次の質問の期待情報利得 上位5件',['質問（赤0・緑1・青2）','nats'],most.map(([id,gain])=>[queryName(queries[id]),gain]))}
    ${disclosure('全候補の位置規則と事後確率',table('中央球の色ごとの参照位置（0=左、1=中央、2=右）',
      ['候補','中央が赤','中央が緑','中央が青','事後確率'],rules.map((rule,id)=>[id,...rule,belief[id]])))}
    ${trace.length ? disclosure('質問と観測の履歴',table('更新の履歴',['回','質問','応答','期待情報利得','事後エントロピー'],
      trace.map((row,i)=>[i+1,queryName(row.query),row.yes?'はい':'いいえ',row.selected_ig,row.entropy]))) : ''}
    <p class="small">この教材では固定した仮説集合上でベイズ更新を行います。出版用Three-ball実験、BMR、ARC-AGIの検証範囲は関連解説に記載しています。</p>`;
}
export function planningView(result,elapsed,input) {
  if (!result) return `<h3>開ループ探索の比較</h3>${values([['終端候補数',input.action_n ** input.horizon],
    ['全列挙の評価見込み',Array.from({length:input.horizon},(_,i)=>input.action_n**(i+1)).reduce((a,b)=>a+b,0)]])}
    <p>実行すると、同じ遷移・観測モデルで全列挙とビーム探索を比較します。行動列に対する計画で、観測ごとの条件分岐は含めません。</p>`;
  return `<h3>開ループ探索の結果</h3>
    ${values([['終端候補数',result.terminal_candidates],['近似差 Gビーム − G全列挙',result.regret],['参考実行時間（ms）',elapsed]])}
    ${table('探索結果',['方法','最良経路（行動ID）','累積G','評価回数'],[['全列挙',result.exact.path.join(' → '),result.exact.score,result.exact.evaluated],
      ['ビーム',result.beam.path.join(' → '),result.beam.score,result.beam.evaluated]])}
    ${table('段ごとの木の展開',['段','全列挙・評価','全列挙・保持','ビーム・評価','ビーム・保持'],
      result.exact.levels.map((level,i)=>[i+1,level.evaluated,level.retained,result.beam.levels[i].evaluated,result.beam.levels[i].retained]))}
    <p class="small">${Math.abs(result.regret) < 1e-9 ? 'この設定では最小Gが一致しました。' : '評価を減らしたビームのGが大きくなりました。'} 実行時間は端末依存の参考値です。</p>`;
}
