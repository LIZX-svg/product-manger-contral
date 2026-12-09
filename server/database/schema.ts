import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ============================================================================
// Schema: business tables
// user_profile / file_attachment platform custom types are replaced with plain text.
// RLS-related declarations are removed.
// customTimestamptz is replaced with standard timestamp(...).notNull().defaultNow()
// where applicable; the raw column timestamptz type is preserved via timestamp.
// ============================================================================

// ---- auto_generation_runs ----
export const autoGenerationRuns = pgTable('auto_generation_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  monthlyTaskId: uuid('monthly_task_id').notNull(),
  runType: varchar('run_type', { length: 50 }).notNull().default('auto_concepts'),
  status: varchar('status', { length: 30 }).notNull().default('pending'),
  triggeredBy: varchar('triggered_by', { length: 30 }).notNull().default('scheduler'),
  readinessPassed: boolean('readiness_passed').default(false),
  readinessDetails: jsonb('readiness_details').default('{}'),
  targetConceptCount: integer('target_concept_count').default(0),
  actualConceptCount: integer('actual_concept_count').default(0),
  itemCountUsed: integer('item_count_used').default(0),
  errorType: varchar('error_type', { length: 50 }),
  errorMessage: text('error_message'),
  retryCount: integer('retry_count').notNull().default(0),
  nextRetryAt: timestamp('next_retry_at', { precision: 3, mode: 'date' }),
  startedAt: timestamp('started_at', { precision: 3, mode: 'date' }),
  completedAt: timestamp('completed_at', { precision: 3, mode: 'date' }),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_auto_generation_runs_task_id').on(table.monthlyTaskId),
  index('idx_auto_generation_runs_status').on(table.status),
  index('idx_auto_generation_runs_run_type').on(table.runType),
  foreignKey({
    columns: [table.monthlyTaskId],
    foreignColumns: [monthlyTasks.id],
    name: 'auto_generation_runs_monthly_task_id_fkey',
  }).onDelete('cascade'),
]);

// ---- validation_tasks ----
export const validationTasks = pgTable('validation_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  conceptId: uuid('concept_id').notNull(),
  deepResearchId: uuid('deep_research_id'),
  version: integer('version').notNull().default(1),
  title: varchar('title', { length: 255 }).notNull(),
  keyHypothesis: text('key_hypothesis').notNull(),
  evidenceGap: text('evidence_gap').notNull(),
  experimentMethod: varchar('experiment_method', { length: 50 }).notNull(),
  methodDetail: text('method_detail').notNull(),
  sampleDesign: text('sample_design').notNull(),
  sampleBasis: text('sample_basis').notNull(),
  passCondition: text('pass_condition').notNull(),
  stopCondition: text('stop_condition').notNull(),
  owner: varchar('owner', { length: 100 }),
  budgetAmount: varchar('budget_amount', { length: 50 }),
  budgetCurrency: varchar('budget_currency', { length: 10 }),
  dueDate: date('due_date'),
  status: varchar('status', { length: 30 }).notNull().default('planned'),
  result: text('result'),
  nextDecision: text('next_decision'),
  outcome: varchar('outcome', { length: 30 }),
  startedAt: timestamp('started_at', { precision: 3, mode: 'date' }),
  completedAt: timestamp('completed_at', { precision: 3, mode: 'date' }),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_validation_tasks_concept').on(table.conceptId),
  index('idx_validation_tasks_status').on(table.status),
  index('idx_validation_tasks_due').on(table.dueDate),
  foreignKey({
    columns: [table.conceptId],
    foreignColumns: [conceptCards.id],
    name: 'validation_tasks_concept_id_fkey',
  }).onDelete('cascade'),
  foreignKey({
    columns: [table.deepResearchId],
    foreignColumns: [deepResearchReports.id],
    name: 'validation_tasks_deep_research_id_fkey',
  }).onDelete('set null'),
]);

// ---- opportunity_item_sources ----
export const opportunityItemSources = pgTable('opportunity_item_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id').notNull(),
  publisher: varchar('publisher', { length: 255 }).notNull(),
  articleTitle: varchar('article_title', { length: 500 }).notNull(),
  sourceUrl: text('source_url').notNull(),
  sourceNature: varchar('source_nature', { length: 50 }).notNull().default('industry_media'),
  isMediaRelay: boolean('is_media_relay').notNull().default(false),
  reportPublishDate: date('report_publish_date'),
  dataStatisticalPeriod: varchar('data_statistical_period', { length: 200 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_opp_sources_item_id').on(table.itemId),
  index('idx_opp_sources_publisher').on(table.publisher),
  foreignKey({
    columns: [table.itemId],
    foreignColumns: [opportunityItems.id],
    name: 'opportunity_item_sources_item_id_fkey',
  }).onDelete('cascade'),
]);

// ---- intelligence_check_runs ----
export const intelligenceCheckRuns = pgTable('intelligence_check_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  runTime: timestamp('run_time', { precision: 3, mode: 'date', withTimezone: true })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  runType: varchar('run_type', { length: 30 }).notNull(),
  status: varchar('status', { length: 50 }).notNull(),
  newCount: integer('new_count').notNull().default(0),
  updatedCount: integer('updated_count').notNull().default(0),
  duplicateCount: integer('duplicate_count').notNull().default(0),
  pendingVerificationCount: integer('pending_verification_count').notNull().default(0),
  coverageGaps: text('coverage_gaps').notNull(),
  failReason: text('fail_reason').notNull(),
  durationMs: integer('duration_ms'),
  sourceCountTotal: integer('source_count_total').notNull().default(0),
  sourceCountSuccess: integer('source_count_success').notNull().default(0),
  sourceCountManual: integer('source_count_manual').notNull().default(0),
  sourceCountFailed: integer('source_count_failed').notNull().default(0),
  sourceCountUnadapted: integer('source_count_unadapted').notNull().default(0),
  substantiveChangeCount: integer('substantive_change_count').notNull().default(0),
  translationChangeCount: integer('translation_change_count').notNull().default(0),
  sourceMaintenanceCount: integer('source_maintenance_count').notNull().default(0),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index('idx_check_runs_run_time').on(table.runTime),
  index('idx_check_runs_status').on(table.status),
]);

// ---- intelligence_sources ----
export const intelligenceSources = pgTable('intelligence_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceName: varchar('source_name', { length: 255 }).notNull().unique(),
  coveredContentTypes: text('covered_content_types').array().notNull().default([]),
  accessMethod: varchar('access_method', { length: 50 }).notNull().default('manual'),
  accessConfig: jsonb('access_config').notNull().default('{}'),
  status: varchar('status', { length: 30 }).notNull().default('active'),
  lastSuccessCheckpoint: varchar('last_success_checkpoint', { length: 500 }),
  lastSuccessAt: timestamp('last_success_at', { precision: 3, mode: 'date' }),
  lastFailureAt: timestamp('last_failure_at', { precision: 3, mode: 'date' }),
  lastFailureReason: text('last_failure_reason'),
  priority: integer('priority').notNull().default(5),
  notes: text('notes').notNull(),
  region: varchar('region', { length: 100 }).notNull().default('未知'),
  sourceNature: varchar('source_nature', { length: 50 }).notNull().default('industry_media'),
  htmlSelector: jsonb('html_selector'),
  feedUrl: varchar('feed_url', { length: 500 }),
  pageUrl: varchar('page_url', { length: 500 }),
  contentScope: text('content_scope').notNull(),
  sourceId: varchar('source_id', { length: 100 }).unique(),
  publisher: varchar('publisher', { length: 255 }),
  sourceType: varchar('source_type', { length: 50 }).default('industry_media'),
  language: varchar('language', { length: 50 }),
  website: varchar('website', { length: 500 }),
  canonicalDomain: varchar('canonical_domain', { length: 255 }),
  feedFormat: varchar('feed_format', { length: 30 }),
  listUrl: varchar('list_url', { length: 500 }),
  articleUrlPattern: varchar('article_url_pattern', { length: 500 }),
  parserVersion: varchar('parser_version', { length: 50 }),
  robotsUrl: varchar('robots_url', { length: 500 }),
  robotsResult: text('robots_result'),
  termsUrl: varchar('terms_url', { length: 500 }),
  termsReviewStatus: varchar('terms_review_status', { length: 30 }).default('pending'),
  permittedUseScope: varchar('permitted_use_scope', { length: 30 }).default('none'),
  loginRequired: boolean('login_required').default(false),
  paywallStatus: varchar('paywall_status', { length: 30 }).default('none'),
  technicalStatus: varchar('technical_status', { length: 30 }).default('unknown'),
  extractionLevel: varchar('extraction_level', { length: 30 }).default('none'),
  deploymentStatus: varchar('deployment_status', { length: 30 }).default('pending_review'),
  checkedAt: timestamp('checked_at', { precision: 6, mode: 'date' }),
  sampleUrls: text('sample_urls').array().default([]),
  parserHints: jsonb('parser_hints').default('{}'),
  rateLimitSeconds: integer('rate_limit_seconds').default(3),
  foodFilterRequired: boolean('food_filter_required').default(false),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  uniqueIndex('intelligence_sources_source_name_key').on(table.sourceName),
  uniqueIndex('idx_intelligence_sources_source_id').on(table.sourceId),
]);

// ---- opportunity_item_versions ----
export const opportunityItemVersions = pgTable('opportunity_item_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id').notNull(),
  version: integer('version').notNull(),
  changeSummary: text('change_summary').notNull(),
  changedFields: text('changed_fields').array().notNull().default([]),
  sourceImpact: varchar('source_impact', { length: 30 }).notNull().default('no_change'),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
}, (table) => [
  uniqueIndex('idx_opp_versions_item_version').on(table.itemId, table.version),
  index('idx_opp_versions_item_id').on(table.itemId),
  foreignKey({
    columns: [table.itemId],
    foreignColumns: [opportunityItems.id],
    name: 'opportunity_item_versions_item_id_fkey',
  }).onDelete('cascade'),
]);

// ---- opportunity_items ----
export const opportunityItems = pgTable('opportunity_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  stableCode: varchar('stable_code', { length: 50 }).notNull().unique(),
  title: varchar('title', { length: 500 }).notNull(),
  contentType: varchar('content_type', { length: 50 }).notNull(),
  objectName: varchar('object_name', { length: 255 }).notNull(),
  region: varchar('region', { length: 100 }).notNull().default('中国'),
  coreFacts: text('core_facts').notNull(),
  sourceName: varchar('source_name', { length: 255 }).notNull(),
  sourceUrl: text('source_url').notNull(),
  sourceNature: varchar('source_nature', { length: 50 }).notNull().default('industry_media'),
  publishDate: date('publish_date'),
  eventDate: date('event_date'),
  firstFoundAt: timestamp('first_found_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  lastCheckedAt: timestamp('last_checked_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  lastSubstantiveUpdateAt: timestamp('last_substantive_update_at', { precision: 3, mode: 'date' }),
  verificationStatus: varchar('verification_status', { length: 30 }).notNull().default('unverified'),
  unconfirmedItems: text('unconfirmed_items').notNull(),
  weilongImplication: text('weilong_implication').notNull(),
  eventFingerprint: varchar('event_fingerprint', { length: 255 }).unique(),
  regionTags: text('region_tags').array().notNull().default([]),
  audienceTags: text('audience_tags').array().notNull().default([]),
  scenarioTags: text('scenario_tags').array().notNull().default([]),
  categoryTags: text('category_tags').array().notNull().default([]),
  controlledTagging: jsonb('controlled_tagging'),
  flavorTags: text('flavor_tags').array().notNull().default([]),
  ingredientTags: text('ingredient_tags').array().notNull().default([]),
  channelTags: text('channel_tags').array().notNull().default([]),
  priceBandTags: text('price_band_tags').array().notNull().default([]),
  applicationRole: varchar('application_role', { length: 50 }),
  applicableFood: text('applicable_food'),
  processLimits: text('process_limits'),
  ingredientEvidence: text('ingredient_evidence'),
  domesticUseVerification: varchar('domestic_use_verification', { length: 30 }),
  relatedItemIds: uuid('related_item_ids').array().notNull().default([]),
  linkedConceptIds: uuid('linked_concept_ids').array().notNull().default([]),
  deletedAt: timestamp('deleted_at', { precision: 3, mode: 'date' }),
  deletedBy: text('deleted_by'),
  deletedCode: varchar('deleted_code', { length: 100 }).notNull(),
  dataStatisticalPeriod: varchar('data_statistical_period', { length: 200 }).notNull(),
  eventRegion: varchar('event_region', { length: 100 }).notNull().default('未知'),
  isLead: boolean('is_lead').notNull().default(false),
  fetchAttempts: integer('fetch_attempts').notNull().default(0),
  lastFetchError: text('last_fetch_error'),
  nextRetryAt: timestamp('next_retry_at', { precision: 3, mode: 'date' }),
  eventId: varchar('event_id', { length: 100 }),
  matchScore: numeric('match_score'),
  matchBasis: text('match_basis'),
  isDemo: boolean('is_demo').notNull().default(false),
  manualEditedFields: text('manual_edited_fields').array().notNull().default([]),
  canonicalUrl: varchar('canonical_url', { length: 1000 }),
  deletedFingerprint: varchar('deleted_fingerprint', { length: 500 }),
  originalTitle: varchar('original_title', { length: 500 }),
  originalCoreFacts: text('original_core_facts'),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  uniqueIndex('opportunity_items_stable_code_key').on(table.stableCode),
  uniqueIndex('idx_opp_items_stable_code').on(table.stableCode),
  uniqueIndex('idx_opp_items_event_fingerprint').on(table.eventFingerprint),
  index('idx_opp_items_content_type').on(table.contentType),
  index('idx_opp_items_verification_status').on(table.verificationStatus),
  index('idx_opp_items_publish_date').on(table.publishDate),
  index('idx_opp_items_category_tags').using('gin', table.categoryTags),
  index('idx_opp_items_ingredient_tags').using('gin', table.ingredientTags),
  index('idx_opp_items_flavor_tags').using('gin', table.flavorTags),
  index('idx_opp_items_channel_tags').using('gin', table.channelTags),
  index('idx_opp_items_deleted_at').on(table.deletedAt),
  index('idx_opportunity_items_event_id').on(table.eventId),
  index('idx_opportunity_items_is_demo').on(table.isDemo),
  index('idx_opportunity_items_deleted_fingerprint').on(table.deletedFingerprint),
]);

// ---- decision_records ----
export const decisionRecords = pgTable('decision_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  conceptId: uuid('concept_id'),
  deepResearchId: uuid('deep_research_id'),
  stage: varchar('stage', { length: 30 }).notNull(),
  decision: varchar('decision', { length: 50 }).notNull(),
  reason: text('reason').notNull(),
  nextSteps: text('next_steps').notNull(),
  reEvaluateCondition: text('re_evaluate_condition').notNull(),
  decisionMaker: text('decision_maker'),
  changeSummary: text('change_summary'),
  snapshotBefore: jsonb('snapshot_before'),
  snapshotAfter: jsonb('snapshot_after'),
  decisionStatus: varchar('decision_status', { length: 30 }).notNull().default('executed'),
  approver: varchar('approver', { length: 100 }),
  approvedAt: timestamp('approved_at', { precision: 3, mode: 'date' }),
  approvalReason: text('approval_reason'),
  followUpTasks: text('follow_up_tasks'),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_decision_records_concept_id').on(table.conceptId),
  index('idx_decision_records_stage').on(table.stage),
  foreignKey({
    columns: [table.conceptId],
    foreignColumns: [conceptCards.id],
    name: 'decision_records_concept_id_fkey',
  }).onDelete('cascade'),
  foreignKey({
    columns: [table.deepResearchId],
    foreignColumns: [deepResearchReports.id],
    name: 'decision_records_deep_research_id_fkey',
  }).onDelete('set null'),
]);

// ---- deep_research_reports ----
export const deepResearchReports = pgTable('deep_research_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  conceptId: uuid('concept_id').notNull(),
  version: integer('version').notNull().default(1),
  consumerValidation: text('consumer_validation').notNull(),
  consumerEvidenceLevel: varchar('consumer_evidence_level', { length: 30 }).notNull().default('unverified'),
  consumerPending: text('consumer_pending').notNull(),
  benchmarksAndCompetitors: text('benchmarks_and_competitors').notNull(),
  benchmarkEvidenceLevel: varchar('benchmark_evidence_level', { length: 30 }).notNull().default('unverified'),
  benchmarkPending: text('benchmark_pending').notNull(),
  productAndProcess: text('product_and_process').notNull(),
  productEvidenceLevel: varchar('product_evidence_level', { length: 30 }).notNull().default('unverified'),
  productPending: text('product_pending').notNull(),
  supplyAndCapability: text('supply_and_capability').notNull(),
  supplyEvidenceLevel: varchar('supply_evidence_level', { length: 30 }).notNull().default('unverified'),
  supplyPending: text('supply_pending').notNull(),
  channelFeasibility: text('channel_feasibility').notNull(),
  channelEvidenceLevel: varchar('channel_evidence_level', { length: 30 }).notNull().default('unverified'),
  channelPending: text('channel_pending').notNull(),
  unitEconomics: text('unit_economics').notNull(),
  economicsEvidenceLevel: varchar('economics_evidence_level', { length: 30 }).notNull().default('unverified'),
  economicsPending: text('economics_pending').notNull(),
  incrementalValue: text('incremental_value').notNull(),
  incrementalEvidenceLevel: varchar('incremental_evidence_level', { length: 30 }).notNull().default('unverified'),
  incrementalPending: text('incremental_pending').notNull(),
  barriers: text('barriers').notNull(),
  barriersEvidenceLevel: varchar('barriers_evidence_level', { length: 30 }).notNull().default('unverified'),
  barriersPending: text('barriers_pending').notNull(),
  validationAndStop: text('validation_and_stop').notNull(),
  validationEvidenceLevel: varchar('validation_evidence_level', { length: 30 }).notNull().default('unverified'),
  validationPending: text('validation_pending').notNull(),
  conclusion: varchar('conclusion', { length: 30 }).notNull().default('pending'),
  conclusionReason: text('conclusion_reason').notNull(),
  requiredResources: text('required_resources').notNull(),
  nextDecisionEvidence: text('next_decision_evidence').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('draft'),
  referencedItems: jsonb('referenced_items').notNull().default('[]'),
  evidenceReviewedAt: timestamp('evidence_reviewed_at', { precision: 3, mode: 'date' }),
  isFinalized: boolean('is_finalized').notNull().default(false),
  finalizedAt: timestamp('finalized_at', { precision: 3, mode: 'date' }),
  finalizedBy: text('finalized_by'),
  conceptSnapshot: jsonb('concept_snapshot'),
  evidenceSnapshot: jsonb('evidence_snapshot'),
  isDemo: boolean('is_demo').notNull().default(false),
  benchmarkStructured: jsonb('benchmark_structured'),
  nonChannelCosts: jsonb('non_channel_costs'),
  barriersStructured: jsonb('barriers_structured'),
  screeningResponse: jsonb('screening_response'),
  deletedAt: timestamp('deleted_at', { precision: 3, mode: 'date' }),
  framework: varchar('framework', { length: 30 }).notNull().default('nine_module'),
  topic: jsonb('topic'),
  currentStatus: jsonb('current_status'),
  targets: jsonb('targets'),
  policyRegulation: jsonb('policy_regulation'),
  socialMediaVolume: jsonb('social_media_volume'),
  scaleStatus: jsonb('scale_status'),
  categorySize: jsonb('category_size'),
  competition: jsonb('competition'),
  brandShare: jsonb('brand_share'),
  productBenchmark: jsonb('product_benchmark'),
  benchmarkPerformance: jsonb('benchmark_performance'),
  consumerInsight: jsonb('consumer_insight'),
  consumerProfile: jsonb('consumer_profile'),
  surveyData: jsonb('survey_data'),
  opportunityDefinition: jsonb('opportunity_definition'),
  newProductDefinition: jsonb('new_product_definition'),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_deep_research_concept_id').on(table.conceptId),
  index('idx_deep_research_status').on(table.status),
  uniqueIndex('idx_deep_research_concept_version').on(table.conceptId, table.version),
  foreignKey({
    columns: [table.conceptId],
    foreignColumns: [conceptCards.id],
    name: 'deep_research_reports_concept_id_fkey',
  }).onDelete('cascade'),
]);

// ---- concept_cards ----
export const conceptCards = pgTable('concept_cards', {
  id: uuid('id').primaryKey().defaultRandom(),
  monthlyTaskId: uuid('monthly_task_id').notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  oneLiner: text('one_liner').notNull(),
  targetAudience: text('target_audience').notNull(),
  scenarioAndTask: text('scenario_and_task').notNull(),
  demandEvidence: text('demand_evidence').notNull(),
  alternativesAndSwitch: text('alternatives_and_switch').notNull(),
  productBase: text('product_base').notNull(),
  flavorTexturePortion: text('flavor_texture_portion').notNull(),
  channelAndPrice: text('channel_and_price').notNull(),
  weilongFit: text('weilong_fit').notNull(),
  differentiation: text('differentiation').notNull(),
  redLinesAndUncertainty: text('red_lines_and_uncertainty').notNull(),
  sourcesAndCheckDate: text('sources_and_check_date').notNull(),
  category: varchar('category', { length: 100 }).notNull(),
  isPlatformConcept: boolean('is_platform_concept').notNull().default(false),
  attractivenessScore: jsonb('attractiveness_score').notNull().default('{}'),
  evidenceStatus: jsonb('evidence_status').notNull().default('{}'),
  screeningResult: varchar('screening_result', { length: 30 }),
  screeningReason: text('screening_reason'),
  screeningQuestions: text('screening_questions'),
  screenedBy: text('screened_by'),
  screenedAt: timestamp('screened_at', { precision: 3, mode: 'date' }),
  referencedItems: jsonb('referenced_items').notNull().default('[]'),
  evidenceReviewedAt: timestamp('evidence_reviewed_at', { precision: 3, mode: 'date' }),
  combinationLogic: text('combination_logic').notNull(),
  platformMergedItems: jsonb('platform_merged_items').notNull().default('[]'),
  platformMergeBasis: text('platform_merge_basis').notNull(),
  logicGraph: jsonb('logic_graph').default('{}'),
  dimCategoryTags: jsonb('dim_category_tags').notNull().default('{}'),
  dimProductSolution: jsonb('dim_product_solution').notNull().default('{}'),
  dimEvidenceItems: jsonb('dim_evidence_items').notNull().default('[]'),
  dimKeyHypothesis: jsonb('dim_key_hypothesis').notNull().default('{}'),
  dimInitialScreening: jsonb('dim_initial_screening').notNull().default('{}'),
  screeningSnapshot: jsonb('screening_snapshot'),
  isDemo: boolean('is_demo').notNull().default(false),
  dimConsumerInsights: jsonb('dim_consumer_insights'),
  dimHealthTarget: jsonb('dim_health_target'),
  dimRegulatoryCheck: jsonb('dim_regulatory_check'),
  generationQuality: jsonb('generation_quality'),
  deletedAt: timestamp('deleted_at', { precision: 3, mode: 'date' }),
  dimAlternativesAndSwitch: jsonb('dim_alternatives_and_switch').notNull().default('{}'),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_concept_cards_task_id').on(table.monthlyTaskId),
  index('idx_concept_cards_screening_result').on(table.screeningResult),
  index('idx_concept_cards_category').on(table.category),
  index('idx_concept_cards_is_demo').on(table.isDemo),
  foreignKey({
    columns: [table.monthlyTaskId],
    foreignColumns: [monthlyTasks.id],
    name: 'concept_cards_monthly_task_id_fkey',
  }).onDelete('cascade'),
]);

// ---- monthly_tasks ----
export const monthlyTasks = pgTable('monthly_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  monthLabel: varchar('month_label', { length: 20 }).notNull(),
  taskName: varchar('task_name', { length: 120 }).notNull().default(''),
  growthProblem: text('growth_problem').notNull(),
  targetAudience: text('target_audience').notNull(),
  scenarios: text('scenarios').notNull(),
  timeWindow: varchar('time_window', { length: 100 }).notNull(),
  priorityCategories: text('priority_categories').notNull(),
  priorityChannels: text('priority_channels').notNull(),
  priceRange: varchar('price_range', { length: 200 }).notNull(),
  availableResources: text('available_resources').notNull(),
  investmentLimit: text('investment_limit').notNull(),
  businessRedLines: text('business_red_lines').notNull(),
  explorationType: varchar('exploration_type', { length: 50 }).notNull().default('category_upgrade'),
  targetConceptCount: integer('target_concept_count').notNull().default(10),
  targetDeepResearchCount: integer('target_deep_research_count').notNull().default(3),
  specialTopic: varchar('special_topic', { length: 200 }),
  status: varchar('status', { length: 30 }).notNull().default('draft'),
  reportSummary: text('report_summary').notNull(),
  reportSnapshot: jsonb('report_snapshot'),
  reportFinalizedAt: timestamp('report_finalized_at', { precision: 3, mode: 'date' }),
  reportFinalizedBy: varchar('report_finalized_by', { length: 100 }),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_monthly_tasks_status').on(table.status),
  index('idx_monthly_tasks_month_label').on(table.monthLabel),
]);

// ---- trend_signals ----
export const trendSignals = pgTable('trend_signals', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: varchar('title', { length: 255 }).notNull(),
  source: varchar('source', { length: 100 }).notNull(),
  coreData: text('core_data').notNull(),
  implication: text('implication').notNull(),
  category: varchar('category', { length: 100 }).notNull(),
  isPreset: boolean('is_preset').notNull().default(false),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_trend_signals_category').on(table.category),
]);

// ---- proposals ----
export const proposals = pgTable('proposals', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  category: varchar('category', { length: 100 }).notNull(),
  trackName: text('track_name').notNull(),
  trackScale: text('track_scale').notNull(),
  targetSegment: text('target_segment').notNull(),
  segmentSize: text('segment_size').notNull(),
  scenePitch: text('scene_pitch').notNull(),
  productConcept: text('product_concept').notNull(),
  overseasBenchmark: text('overseas_benchmark').notNull(),
  domesticCompetitors: text('domestic_competitors').notNull(),
  innovationPoints: text('innovation_points').notNull(),
  barriers: text('barriers').notNull(),
  channelStrategy: text('channel_strategy').notNull(),
  compliancePath: text('compliance_path').notNull(),
  assumptions: text('assumptions').notNull(),
  validationMethod: text('validation_method').notNull(),
  priorityScore: integer('priority_score').notNull().default(0),
  status: varchar('status', { length: 50 }).notNull().default('pending'),
  overseasBenchmarkDetail: jsonb('overseas_benchmark_detail').default('[]'),
  domesticCompetitorsDetail: jsonb('domestic_competitors_detail').default('[]'),
  scoreDimensions: jsonb('score_dimensions').default('{}'),
  totalScore: numeric('total_score').notNull().default('0.0'),
  scoreGrade: varchar('score_grade', { length: 10 }).notNull().default('C'),
  channelMatch: jsonb('channel_match').default('{}'),
  industryAnalysis: jsonb('industry_analysis').default('{}'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('_created_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdBy: text('_created_by'),
  updatedAt: timestamp('_updated_at', { precision: 3, mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedBy: text('_updated_by'),
}, (table) => [
  index('idx_proposals_priority_score').on(table.priorityScore),
  index('idx_proposals_category').on(table.category),
  index('idx_proposals_status').on(table.status),
  index('idx_proposals_is_demo').on(table.isDemo),
]);

// Table aliases
export const autoGenerationRunsTable = autoGenerationRuns;
export const conceptCardsTable = conceptCards;
export const decisionRecordsTable = decisionRecords;
export const deepResearchReportsTable = deepResearchReports;
export const intelligenceCheckRunsTable = intelligenceCheckRuns;
export const intelligenceSourcesTable = intelligenceSources;
export const monthlyTasksTable = monthlyTasks;
export const opportunityItemSourcesTable = opportunityItemSources;
export const opportunityItemVersionsTable = opportunityItemVersions;
export const opportunityItemsTable = opportunityItems;
export const proposalsTable = proposals;
export const trendSignalsTable = trendSignals;
export const validationTasksTable = validationTasks;
