// Version 2.0 exchange types. The matching JSON Schema is validated by the server.

export type WukanId = string;

export type WukanText = string;

export type WukanNonempty = string;

export type WukanNullableText = string | null;

export type WukanNullableId = WukanId | null;

export type WukanIdList = Array<WukanId>;

export type WukanStringList = Array<string>;

export type WukanNullableNumber = number | null;

export type WukanNullableNonnegative = number | null;

export type WukanNullablePositive = number | null;

export type WukanNullablePositiveInt = number | null;

export type WukanNullableNonnegativeInt = number | null;

export type WukanNullableDate = string | null;

export type WukanNullableDatetime = string | null;

export type WukanVerification = "verified" | "reported" | "estimated" | "unverified";

export type WukanStrength = "high" | "medium" | "low" | "insufficient";

export type WukanStage = "exploration" | "concept_screening" | "deep_research" | "product_validation";

export type WukanTargetKind = "project" | "finding" | "metric" | "survey" | "benchmark" | "concept" | "definition_item";

export type WukanFillStatus = "missing" | "draft" | "filled_pending_review" | "confirmed" | "deferred" | "not_applicable";

export type WukanGapStatus = "pending" | "in_progress" | "filled_pending_review" | "confirmed" | "deferred" | "not_applicable" | "closed_unresolved";

export type WukanSectionId = "macro" | "industry" | "competition" | "product" | "consumer" | "opportunity";

export type WukanDimensionList = Array<"Purpose" | "Product" | "Profit" | "Position" | "Place" | "Promotion">;

export type WukanSlot = {
  target_kind: WukanTargetKind;
  target_id: WukanId;
  field_key: WukanNonempty;
  required_stage: WukanStage;
  required: boolean;
  applicable: boolean;
  blocking: boolean;
  defer_reason?: WukanNullableText;
  reviewed_by?: WukanNullableId;
};

export type WukanProject = {
  project_id: WukanId;
  title: WukanNonempty;
  category_key: WukanNonempty;
  category_label: WukanNonempty;
  entry_type: "market_opportunity" | "existing_concept";
  structure_variant: "A" | "B";
  status: "draft" | "researching" | "review_pending" | "more_evidence" | "deep_research" | "completed" | "on_hold" | "archived";
  revision_id: WukanId;
  revision_number: number;
  parent_revision_id?: WukanNullableId;
  monthly_task_ids?: WukanIdList;
  research_run_ids?: WukanIdList;
  existing_concept_ids?: WukanIdList;
  owner_id?: WukanNullableId;
  reviewer_id?: WukanNullableId;
  theme?: WukanText;
  current_state?: WukanText;
  goal?: WukanText;
  preface?: WukanText;
  stage: WukanStage;
  scope?: Record<string, unknown>;
  shared_design?: Record<string, unknown>;
  required_slots?: Array<WukanSlot>;
  finalized_at?: WukanNullableDatetime;
  finalized_by?: WukanNullableId;
  created_at?: WukanNullableDatetime;
  updated_at?: WukanNullableDatetime;
};

export type WukanFinding = {
  finding_id: WukanId;
  section_id: WukanSectionId;
  module_id: WukanNonempty;
  sort_order?: number;
  heading: WukanNonempty;
  body?: WukanText;
  claim_type: "fact" | "inference" | "hypothesis";
  implication?: WukanText;
  strength: WukanStrength;
  metric_ids?: WukanIdList;
  asset_refs?: WukanIdList;
  fill_status: WukanFillStatus;
};

export type WukanEvidence = {
  evidence_id: WukanId;
  source_type: "opportunity_library" | "public_web" | "official_document" | "research_paper" | "internal_report" | "survey" | "sku_audit" | "attachment" | "historical_proposal";
  source_name: WukanNonempty;
  source_nature?: WukanNullableText;
  opportunity_item_id?: WukanNullableId;
  opportunity_code?: WukanNullableText;
  opportunity_version?: WukanNullablePositiveInt;
  parent_evidence_id?: WukanNullableId;
  publisher?: WukanNullableText;
  url?: string | null;
  file_asset_id?: WukanNullableId;
  locator: WukanNonempty;
  excerpt: WukanNonempty;
  publish_date?: WukanNullableDate;
  effective_date?: WukanNullableDate;
  collected_at?: WukanNullableDatetime;
  region?: WukanNullableText;
  period_label?: WukanNullableText;
  period_start?: WukanNullableDate;
  period_end?: WukanNullableDate;
  verification_status: WukanVerification;
  origin_group_key?: WukanNullableText;
  internal_access?: boolean;
  verified_by?: WukanNullableId;
  verified_at?: WukanNullableDatetime;
};

export type WukanEvidenceLink = {
  link_id: WukanId;
  evidence_id: WukanId;
  target_kind: WukanTargetKind;
  target_id: WukanId;
  field_key?: WukanNullableText;
  relation: "supports" | "partial" | "contradicts";
  basis: WukanNonempty;
  boundary: WukanNonempty;
  strength: WukanStrength;
};

export type WukanMetric = {
  metric_id: WukanId;
  name: WukanNonempty;
  value?: WukanNullableNumber;
  value_min?: WukanNullableNumber;
  value_max?: WukanNullableNumber;
  raw_text?: WukanNullableText;
  unit: WukanNonempty;
  metric_kind: "actual" | "forecast" | "target" | "survey_intent" | "estimate";
  category_scope?: WukanNullableText;
  market?: WukanNullableText;
  channel_scope?: WukanNullableText;
  period_label?: WukanNullableText;
  period_start?: WukanNullableDate;
  period_end?: WukanNullableDate;
  comparison_period?: WukanNullableText;
  period_applicable: boolean;
  denominator?: WukanNullablePositiveInt;
  numerator?: WukanNullableNonnegativeInt;
  denominator_definition?: WukanNullableText;
  survey_id?: WukanNullableId;
  question_id?: WukanNullableText;
  benchmark_id?: WukanNullableId;
  direction_id?: WukanNullableId;
  evidence_ids?: WukanIdList;
  verification_status: WukanVerification;
  notes?: WukanNullableText;
};

export type WukanPrice = {
  currency: string;
  price_type: "retail" | "promotion" | "wholesale" | "target" | "other";
  amount?: WukanNullableNonnegative;
  amount_min?: WukanNullableNonnegative;
  amount_max?: WukanNullableNonnegative;
  net_weight?: WukanNullablePositive;
  net_weight_unit?: "g" | "kg" | null;
  units_per_pack?: WukanNullablePositiveInt;
  weight_basis?: "whole_pack" | "one_unit" | null;
  observed_date?: WukanNullableDate;
  sku_or_spec?: WukanNullableText;
  target_per_100g_min?: WukanNullableNonnegative;
  target_per_100g_max?: WukanNullableNonnegative;
  calculated_per_100g?: WukanNullableNonnegative;
  calculated_per_100g_min?: WukanNullableNonnegative;
  calculated_per_100g_max?: WukanNullableNonnegative;
};

export type WukanBenchmark = {
  benchmark_id: WukanId;
  sku_key: WukanNonempty;
  product_key?: WukanNullableText;
  brand?: WukanNullableText;
  product_name: WukanNonempty;
  market?: WukanNullableText;
  channel?: WukanNullableText;
  observed_date?: WukanNullableDate;
  category?: WukanNullableText;
  base?: WukanNullableText;
  shape?: WukanNullableText;
  texture?: WukanNullableText;
  process?: WukanNullableText;
  flavor?: WukanNullableText;
  ingredient_list?: WukanNullableText;
  selling_points?: WukanStringList;
  nutrition_observations?: Array<Record<string, unknown>>;
  price?: WukanPrice | null;
  market_stage?: WukanNullableText;
  performance_metric_ids?: WukanIdList;
  evidence_ids?: WukanIdList;
  asset_refs?: WukanIdList;
};

export type WukanQuestion = {
  question_id: WukanId;
  question_text: WukanNonempty;
  valid_n?: WukanNullablePositiveInt;
  response_type?: WukanNullableText;
  score_definition?: WukanNullableText;
  metric_ids?: WukanIdList;
};

export type WukanSurvey = {
  survey_id: WukanId;
  title: WukanNonempty;
  method: "UA" | "qualitative" | "quantitative" | "concept_test" | "sensory_test" | "lab_test" | "retail_audit" | "other" | "unknown";
  research_date?: WukanNullableDate;
  recruitment_scope?: WukanNullableText;
  eligible_audience?: WukanNullableText;
  sample_total?: WukanNullablePositiveInt;
  sample_valid?: WukanNullablePositiveInt;
  sampling_method?: WukanNullableText;
  direction_id?: WukanNullableId;
  concept_revision?: WukanNullableText;
  instrument?: WukanNullableText;
  questions?: Array<WukanQuestion>;
  evidence_ids?: WukanIdList;
  notes?: WukanNullableText;
};

export type WukanDefinitionItem = {
  definition_item_id: WukanId;
  row_id: "p.brand" | "p.name" | "p.category" | "p.standard" | "p.base.shape" | "p.base.size" | "p.base.texture" | "p.base.color" | "p.flavor.origin" | "p.flavor.taste" | "p.pack.spec" | "p.pack.form" | "p.pack.material" | "p.pack.look" | "p.ingredients" | "p.shelf_life" | "p.benefit" | "profit.retail_price" | "profit.margin" | "profit.cost" | "profit.price_chain" | "position.people" | "position.market" | "position.track" | "place.channel" | "promotion.claim" | "promotion.content";
  value?: WukanNullableText;
  design_basis?: WukanNullableText;
  fill_status: WukanFillStatus;
  evidence_ids?: WukanIdList;
  asset_refs?: WukanIdList;
};

export type WukanDirection = {
  direction_id: WukanId;
  concept_id?: WukanNullableId;
  name: WukanNonempty;
  product_name?: WukanNullableText;
  product_category?: WukanNullableText;
  brand_name?: WukanNullableText;
  one_liner: WukanNonempty;
  audience?: WukanNullableText;
  scenario_task?: WukanNullableText;
  need_claim?: WukanNullableText;
  reference_alternatives?: WukanNullableText;
  differentiation?: WukanNullableText;
  purchase_hypothesis?: WukanNullableText;
  purpose?: WukanNullableText;
  position_people?: WukanNullableText;
  position_market?: WukanNullableText;
  position_track?: WukanNullableText;
  benefit_hypothesis?: WukanNullableText;
  health_target?: Record<string, unknown> | null;
  regulatory_review?: Record<string, unknown> | null;
  risks?: WukanNullableText;
  validation_plan?: WukanNullableText;
  price_options?: Array<WukanPrice>;
  benchmark_ids?: WukanIdList;
  asset_refs?: WukanIdList;
  definition_items?: Array<WukanDefinitionItem>;
  screening?: "deep_research" | "more_evidence" | "hold" | null;
  covered_dimensions?: WukanDimensionList;
  deferred_dimensions?: WukanDimensionList;
};

export type WukanGap = {
  gap_id: WukanId;
  template_id?: WukanNullableId;
  target_kind: WukanTargetKind;
  target_id: WukanId;
  field_key: WukanNonempty;
  metric_name: WukanNonempty;
  suggested_source?: WukanNullableText;
  required_caliber: WukanNonempty;
  judgment_to_verify: WukanNonempty;
  required_stage: WukanStage;
  blocking: boolean;
  owner_id?: WukanNullableId;
  due_date?: WukanNullableDate;
  status: WukanGapStatus;
  filled_value?: WukanNullableText;
  filled_metric_ids?: WukanIdList;
  evidence_ids?: WukanIdList;
  reviewed_by?: WukanNullableId;
  reviewed_at?: WukanNullableDatetime;
  defer_reason?: WukanNullableText;
  existing_validation_task_id?: WukanNullableId;
};

export type WukanDecision = {
  decision_id: WukanId;
  target_kind: "project" | "concept";
  target_id: WukanId;
  stage: WukanStage;
  decision: "proceed_validation" | "more_evidence" | "adjust" | "hold";
  reason: WukanNonempty;
  next_steps?: WukanNullableText;
  evidence_ids?: WukanIdList;
  reviewer_id: WukanId;
  decided_at: string;
};

export type WukanAsset = {
  asset_id: WukanId;
  file_name: WukanNonempty;
  mime_type?: WukanNullableText;
  sha256?: string | null;
  role: "source_image" | "benchmark_reference" | "concept_illustration" | "prototype" | "test_record" | "other";
  source_locator?: WukanNullableText;
  relative_path?: WukanNullableText;
  access_scope?: WukanNullableText;
};

export type WukanPackage = {
  schema_version: "2.0";
  package_id: WukanId;
  exported_at?: string | null;
  project: WukanProject;
  findings: Array<WukanFinding>;
  evidence_refs: Array<WukanEvidence>;
  evidence_links: Array<WukanEvidenceLink>;
  metrics: Array<WukanMetric>;
  benchmarks: Array<WukanBenchmark>;
  surveys: Array<WukanSurvey>;
  directions: Array<WukanDirection>;
  gaps: Array<WukanGap>;
  decisions: Array<WukanDecision>;
  assets: Array<WukanAsset>;
};
