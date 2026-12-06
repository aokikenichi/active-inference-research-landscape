import {data, recordFor} from './site-data.mjs';

const field = (key, label, values, names) => ({key, label, values, names});
const props = (key, label, property = key, names) => field(key, label, row => row[property], names);
const domains = props('domain', '研究領域', 'domain_ids', key => recordFor(key)?.title_ja ?? key);
const paper = key => {
  const row = recordFor(key);
  return row ? `${row.id} · ${row.title_ja}` : key;
};
const evidence = key => {
  const row = recordFor(key);
  return row ? `${row.id} · ${row.question_ja}` : key;
};
export const labels = {
  published: '学術誌掲載', preprint: 'プレプリント', book_chapter: '書籍の章', conference: '会議発表・会議録',
  technical_report: '技術報告', open: '全文公開', unknown: '未確認', closed: '全文非公開',
  reported: '介入の報告あり', none_for_mechanism: '関連機構への介入なし', not_assessed: '評価対象外',
  reported_in_study: '研究内で比較あり', not_established_in_audit: '監査範囲で未確認', not_verified: '独立追試は未確認',
  direct_for_stated_calculation: '対象の計算に直接対応', direct_for_task_demonstration: '課題の結果に直接対応',
  indirect_for_mechanism: '機構には間接的', model_scoped: '対象モデルの範囲', adjacent_framework: '隣接枠組み',
  behavioral_task: '行動課題', clinical_group_model_fit: '臨床群のモデル適合', computational_benchmark: '計算ベンチマーク',
  mathematical_or_code_audit: '数理・コード監査', pharmacological_intervention: '薬理介入',
  physical_or_mixed_robot_demonstration: '実機・混合ロボット実験', secondary_model_comparison: '二次的モデル比較',
  signal_recording_with_task: '課題中の信号記録', simulation: 'シミュレーション',
  selected_results_checked: '結果の該当箇所を確認', abstract_or_step3_only: '抄録またはStep 3の記述',
  step4_recomputed_or_compared: 'Step 4で再計算・比較', varies_inherited_step2: 'Step 2から引継ぎ・確認範囲は個別',
  arxiv_and_meta_abstract_checked: 'arXivとMetaの抄録確認',
  publication_caption_rechecked_code_comparison_inherited: '図注を再確認・コード比較を引継ぎ',
  bibliographic_source_found: '書誌出典を確認', origin_sections_checked: '原典の該当箇所を確認',
  checked_primary: '原典で照合', not_recorded: '記録なし・未確認', not_tested: '未検証',
  supports: '支持', qualified: '条件付き', supports_scoped_comparison: '限定条件での比較を支持',
  limits: '限定', limits_scope: '適用範囲を限定', contrast: '比較', alternative: '代替・対照',
  context: '文脈', adjacent_context: '隣接研究', illustrates: '例示',
  conceptual: '概念的関連', theoretical_basis: '理論的基盤', extension: '理論的拡張',
  application: '工学的応用', critique: '批判', empirical_question: '実証上の問い',
  theory: '理論', brain: '脳・認知', ai: 'AI', robotics: 'ロボティクス', reasoning: '人工的推論', critiques: '批判・検証',
  established: 'Established · 確立した関係', hypothetical: 'Hypothetical · 研究仮説',
  index_confirmed_direct_page_unavailable: '検索索引で確認・原典ページの直接取得は未確認',
  indexed_or_institutional_metadata_checked: '索引または機関の書誌を確認',
  primary_arxiv_record_confirmed: 'arXiv原典の書誌を確認',
  arxiv_metadata_and_doi_checked: 'arXivの著者・題名・DOIを照合',
  arxiv_pdf_abstract_and_introduction_checked: 'arXiv PDFの抄録・序論を確認',
  scope_and_task_in_abstract_and_introduction_checked: '抄録・序論で課題設定を確認',
  arxiv_abstract_and_pdf_retrieved_step5: 'Step 5でarXiv書誌とPDFを取得',
  publisher_html_retrieved_step5: 'Step 5で出版社HTMLを取得',
  indexed_record_confirmed: '索引レコードを確認', publisher_and_pubmed_checked: '出版社とPubMedを照合',
  inherited_step2_with_selected_public_sections_checked: 'Step 2を引継ぎ・公開箇所を選択確認',
  selected_pdf_results_and_references_checked: 'PDFの該当結果と参考文献を確認',
};
export const label = value => value === null || value === undefined || value === '' ? '未確認' :
  labels[value] ?? String(value);
export const statusName = key => data.claim_statuses.find(row => row.id === key)?.label_ja ?? label(key);
export const classes = key => data.editorial_classes.find(row => row.id === key)?.label_ja ?? label(key);
const byLabel = (key, name, property = key) => props(key, name, property, label);
const text = (...values) => values.flat(Infinity).filter(x => x != null).join(' ');

export const explorers = {
  'paper-explorer': {
    dataset: 'papers', placeholder: '例：Friston、自由エネルギー、AI-P040', sort: 'newest',
    search: row => text(row.id, row.title_ja, row.title_en, row.authors, row.keywords),
    facets: [domains, props('year', '発表年'), props('difficulty', '難易度'), props('importance', '重要度'),
      byLabel('publication', '査読・出版区分', 'publication_status'), byLabel('access', 'Open Access', 'open_access'),
      props('type', 'Evidence Type', 'evidence_types')],
  },
  'evidence-explorer': {
    dataset: 'evidence', placeholder: '例：ドーパミン、ロボット、AI-E002',
    search: row => text(row.id, row.question_ja, row.finding_ja, row.subject_ja, row.paper_ids),
    facets: [domains, props('type', 'Evidence Type', 'evidence_type'), byLabel('design', 'Study Design', 'study_design'),
      byLabel('directness', 'Directness'), byLabel('specificity', 'Active Inference Specificity', 'active_inference_specificity'),
      byLabel('comparison', 'Competitor Comparison', 'competitor_comparison'),
      field('intervention', 'Causal Intervention', row => row.causal_intervention.status, label),
      byLabel('replication', 'Independent Replication', 'independent_replication'),
      byLabel('verification', 'Verification Status', 'verification_status')],
  },
  'claim-explorer': {
    dataset: 'claims', placeholder: '例：神経機構、AI-C017',
    search: row => text(row.id, row.claim_ja, row.assessment_ja, row.support_paper_ids, row.critical_paper_ids, row.evidence_ids),
    facets: [props('status', '評価区分', 'status', statusName), props('category', '編集区分', 'category', classes),
      field('domain', '関連研究領域', row => [...row.support_paper_ids, ...row.critical_paper_ids, ...row.evidence_ids]
        .flatMap(id => recordFor(id)?.domain_ids ?? []), domains.names),
      props('support', '支持論文', 'support_paper_ids', paper), props('critique', '批判論文', 'critical_paper_ids', paper),
      props('evidence', '関連Evidence', 'evidence_ids', evidence)],
  },
  glossary: {
    dataset: 'glossary', placeholder: '例：事後、entropy、AI-G001',
    search: row => text(row.id, row.term_en, row.term_ja), facets: [],
  },
  timeline: {
    dataset: 'timeline', placeholder: '出来事・年で検索', sort: 'newest',
    search: row => text(row.period, row.summary_ja, row.impact_ja, row.sort_year),
    facets: [byLabel('track', '研究トラック', 'tracks'), props('year', '年', 'sort_year')],
  },
  labs: {
    dataset: 'labs', placeholder: '例：T-Maze、規則、LAB-06',
    search: row => text(row.id, row.title_en, row.title_ja, row.goal_ja),
    facets: [props('difficulty', '難易度'), domains],
  },
  mathematics: {
    dataset: 'equations', grouped: true, placeholder: '例：EFE、エントロピー',
    search: row => text(row.id, row.title_en, row.title_ja, row.problem_ja),
    facets: [props('level', '段階')], 
  },
  'open-questions': {
    dataset: 'open_questions', placeholder: '研究課題を探す',
    search: row => text(row.id, row.title_en, row.title_ja, row.next_step_ja),
    facets: [domains, props('category', '分野')],
  },
};
export const valuesFor = (facet, row) => {
  const value = facet.values(row);
  return [...new Set((Array.isArray(value) ? value : [value]).filter(x => x != null).map(String))];
};
