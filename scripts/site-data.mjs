import {readFileSync} from 'node:fs';
import {join} from 'node:path';

export const read = path => readFileSync(path, 'utf8');
export const json = path => JSON.parse(read(path));
export const siteConfig = json('site-config.json');
export const version = siteConfig.version;
export const origin = new URL(process.env.SITE_URL ??
  'https://aokikenichi.github.io/active-inference-research-landscape/');
if (!['http:', 'https:'].includes(origin.protocol) || !origin.pathname.endsWith('/') || origin.search || origin.hash) {
  throw new Error('SITE_URL must be a project URL ending in /');
}
export const {routes, aliases, alias_path_pattern: aliasPattern} = json('design/sitemap.json');
export const navigation = json('design/navigation.json');
export const tokens = json('design/design_tokens.json');

export const figures = json('figures/figure_catalog.json');
export const widgets = json('design/widget_contract.json');

// Dataset and top-level field allowlists. Nested audit/provenance shapes are projected separately.
const allowlist = {
  papers: 'id title_en title_ja authors year online_first venue volume issue pages_or_article publication_note doi arxiv_id domain_ids evidence_type publication_status difficulty importance source_urls verification checked_on versions verification_dimensions open_access full_text_url summary_ja keywords venue_status subdomain_ids evidence_ids claim_ids evidence_types researcher_ids timeline_ids equation_ids lab_ids open_question_ids version_of_record related_paper_ids',
  evidence: 'id paper_ids domain_ids subdomain_ids question_ja evidence_type study_design subject_ja sample_size sample_size_status comparison_models competitor_comparison outcome_metric_ja finding_ja authors_interpretation_ja limitations_ja alternative_explanation_ja directness active_inference_specificity causal_intervention independent_replication verification_status source_locator source_urls claim_ids',
  claims: 'id claim_ja evidence_type support_paper_ids critical_paper_ids assessment_ja status verification checked_on source_urls step2_status step3_status step3_reason_ja evidence_ids category',
  claim_evidence_relations: 'id claim_id evidence_id relation_type rationale_ja checked_on',
  domains: 'id title_en title_ja scope_ja portal_note_ja paper_ids verification checked_on',
  domain_relations: 'id source_domain_id target_domain_id relation_type description_ja citation_verified',
  equations: 'id title_en title_ja level problem_ja intuition_ja latex symbols_ja derivation_ja conditions_ja example_ja active_inference_role_ja ai_relationship_ja related_equation_ids domain_ids paper_ids sources difficulty misconception_ja verification evidence_type checked_on lab_ids concept_ids',
  glossary: 'id term_en term_ja definition_ja domain_ids paper_ids difficulty verification checked_on equation_ids',
  labs: 'id title_en title_ja domain_ids paper_ids source_urls evidence_type difficulty goal_ja equation_ids outputs_ja visualisation_ja algorithm_ja interpretation_note_ja evidence_ids control_contract launch_seed',
  subdomains: 'id title_en title_ja domain_ids paper_ids evidence_ids',
  timeline: 'id period tracks summary_ja paper_ids impact_ja verification checked_on sort_year domain_ids',
  ai_comparisons: 'id name_en name_ja problem_ja objective_latex state_representation_ja generative_model_ja future_prediction_ja uncertainty_ja information_gain_ja policy_selection_ja learning_ja complexity_ja evidence_ja similarity_ja difference_ja equivalence_conditions_ja paper_ids domain_ids checked_on difficulty verification evidence_type source_urls',
  open_questions: 'id title_en title_ja domain_ids paper_ids source_urls evidence_type verification checked_on difficulty next_step_ja claim_ids evidence_ids category priority',
  reading_paths: 'id title_en title_ja difficulty prerequisites_ja page_ids paper_ids lab_ids equation_ids sequence_ja',
  researchers: 'id name_en focus_ja affiliation affiliation_scope paper_ids verification checked_on',
  research_groups: 'id title_en title_ja domain_ids paper_ids source_urls evidence_type verification checked_on',
  paper_relations: 'id source_paper_id target_paper_id relation_type description_ja evidence_type verification checked_on relation_scope citation_verified',
  precision_terms: 'id term_en term_ja definition_ja category paper_ids evidence_ids',
  robots: 'id paper_ids evidence_ids platform environment task_ja',
  software: 'id title_en title_ja domain_ids paper_ids source_urls language version implementation_url scope_ja difficulty',
  framework_links: 'id status frameworks paper_ids text_ja',
  concept_dependencies: 'id from_equation_id to_equation_id type relation_scope',
  claim_statuses: 'id label_ja',
  editorial_classes: 'id label_ja label_en',
  technical_notes: 'id paper_ids evidence_ids claim_ids status title_ja',
};
const objectFields = {
  verification_dimensions: 'existence bibliography full_text claim_support direct_http',
  causal_intervention: 'status target_ja demonstrates_aif_specific_mechanism',
  sample_size: 'group n unit',
  versions: 'type url id date doi title note',
  sources: 'paper_id location url',
  control_contract: 'key label_ja default minimum maximum step',
};
const pick = (object, fields) => Object.fromEntries(fields.split(' ')
  .filter(key => Object.hasOwn(object, key)).map(key => [key, object[key]]));
export const data = Object.fromEntries(Object.entries(allowlist).map(([name, fields]) => [
  name,
  json(join('data', name + '.json')).filter(row => name === 'labs' ? row.public === true : row.public !== false)
    .map(row => {
      const projection = pick(row, fields);
      for (const [key, allowed] of Object.entries(objectFields)) {
        const value = projection[key];
        if (Array.isArray(value)) projection[key] = value.map(item => typeof item === 'object' && item !== null ? pick(item, allowed) : item);
        else if (value && typeof value === 'object') projection[key] = pick(value, allowed);
      }
      if (name === 'evidence' && row.sample_size_status !== 'checked_primary') projection.sample_size = null;
      if (name === 'evidence' && row.sample_size_status === 'inherited_step3_pending') projection.subject_ja = null;
      return projection;
    }),
]));
export const csvDatasets = ['papers', 'equations', 'domains', 'evidence', 'claims', 'claim_evidence_relations', 'timeline', 'labs', 'ai_comparisons', 'open_questions'];
export const counts = Object.fromEntries(Object.entries(data).map(([name, rows]) => [name, rows.length]));
export const records = new Map(Object.values(data).flat().map(row => [row.id.toLowerCase(), row]));
export const byRoute = new Map(routes.map(route => [route.id.toLowerCase(), route]));
if (byRoute.size !== routes.length || new Set(routes.map(x => x.path)).size !== routes.length) {
  throw new Error('Duplicate route ID or path');
}
export const siteName = 'Active Inference Research Landscape';
export const series = [
  ['Vol. 01', 'JEPA', 'Predictive Representation', 'https://aokikenichi.github.io/jepa-research-landscape/'],
  ['Vol. 02', 'Successor Representation', 'Predictive Occupancy', 'https://aokikenichi.github.io/successor-representation-landscape/'],
  ['Vol. 03', 'Active Inference', 'Belief, Information & Agency', null],
];
export const nameOf = row => row?.title_ja || row?.term_ja || row?.title_en || row?.name_ja ||
  row?.name_en || row?.question_ja || row?.claim_ja || row?.summary_ja;
export const recordFor = id => records.get(id.toLowerCase());
export const routeFor = id => byRoute.get(aliases[id.toLowerCase()] ?? id.toLowerCase());
export function jsonText(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
}
