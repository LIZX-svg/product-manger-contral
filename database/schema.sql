--
-- PostgreSQL database dump
--

\restrict 9I2e0x9S0kLu80HmtAZeFfFEACoFxD0qBv3zyi5KbIuh6QVmyCCJeSMsyz6yig6

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: auto_generation_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auto_generation_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    monthly_task_id uuid NOT NULL,
    run_type character varying(50) DEFAULT 'auto_concepts'::character varying NOT NULL,
    status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    triggered_by character varying(30) DEFAULT 'scheduler'::character varying NOT NULL,
    readiness_passed boolean DEFAULT false,
    readiness_details jsonb DEFAULT '{}'::jsonb,
    target_concept_count integer DEFAULT 0,
    actual_concept_count integer DEFAULT 0,
    item_count_used integer DEFAULT 0,
    error_type character varying(50),
    error_message text,
    retry_count integer DEFAULT 0 NOT NULL,
    next_retry_at timestamp(3) with time zone,
    started_at timestamp(3) with time zone,
    completed_at timestamp(3) with time zone,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: concept_cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.concept_cards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    monthly_task_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    one_liner text NOT NULL,
    target_audience text NOT NULL,
    scenario_and_task text NOT NULL,
    demand_evidence text NOT NULL,
    alternatives_and_switch text NOT NULL,
    product_base text NOT NULL,
    flavor_texture_portion text NOT NULL,
    channel_and_price text NOT NULL,
    weilong_fit text NOT NULL,
    differentiation text NOT NULL,
    red_lines_and_uncertainty text NOT NULL,
    sources_and_check_date text NOT NULL,
    category character varying(100) NOT NULL,
    is_platform_concept boolean DEFAULT false NOT NULL,
    attractiveness_score jsonb DEFAULT '{}'::jsonb NOT NULL,
    evidence_status jsonb DEFAULT '{}'::jsonb NOT NULL,
    screening_result character varying(30),
    screening_reason text,
    screening_questions text,
    screened_by text,
    screened_at timestamp(3) with time zone,
    referenced_items jsonb DEFAULT '[]'::jsonb NOT NULL,
    evidence_reviewed_at timestamp(3) with time zone,
    combination_logic text DEFAULT ''::text NOT NULL,
    platform_merged_items jsonb DEFAULT '[]'::jsonb NOT NULL,
    platform_merge_basis text DEFAULT ''::text NOT NULL,
    logic_graph jsonb DEFAULT '{}'::jsonb,
    dim_category_tags jsonb DEFAULT '{}'::jsonb NOT NULL,
    dim_product_solution jsonb DEFAULT '{}'::jsonb NOT NULL,
    dim_evidence_items jsonb DEFAULT '[]'::jsonb NOT NULL,
    dim_key_hypothesis jsonb DEFAULT '{}'::jsonb NOT NULL,
    dim_initial_screening jsonb DEFAULT '{}'::jsonb NOT NULL,
    screening_snapshot jsonb,
    is_demo boolean DEFAULT false NOT NULL,
    dim_consumer_insights jsonb,
    dim_health_target jsonb,
    dim_regulatory_check jsonb,
    generation_quality jsonb,
    deleted_at timestamp(3) with time zone,
    dim_alternatives_and_switch jsonb DEFAULT '{}'::jsonb NOT NULL,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: decision_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.decision_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    concept_id uuid,
    deep_research_id uuid,
    stage character varying(30) NOT NULL,
    decision character varying(50) NOT NULL,
    reason text NOT NULL,
    next_steps text NOT NULL,
    re_evaluate_condition text NOT NULL,
    decision_maker text,
    change_summary text,
    snapshot_before jsonb,
    snapshot_after jsonb,
    decision_status character varying(30) DEFAULT 'executed'::character varying NOT NULL,
    approver character varying(100),
    approved_at timestamp(3) with time zone,
    approval_reason text,
    follow_up_tasks text,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: deep_research_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deep_research_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    concept_id uuid NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    consumer_validation text DEFAULT ''::text NOT NULL,
    consumer_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    consumer_pending text DEFAULT ''::text NOT NULL,
    benchmarks_and_competitors text DEFAULT ''::text NOT NULL,
    benchmark_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    benchmark_pending text DEFAULT ''::text NOT NULL,
    product_and_process text DEFAULT ''::text NOT NULL,
    product_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    product_pending text DEFAULT ''::text NOT NULL,
    supply_and_capability text DEFAULT ''::text NOT NULL,
    supply_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    supply_pending text DEFAULT ''::text NOT NULL,
    channel_feasibility text DEFAULT ''::text NOT NULL,
    channel_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    channel_pending text DEFAULT ''::text NOT NULL,
    unit_economics text DEFAULT ''::text NOT NULL,
    economics_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    economics_pending text DEFAULT ''::text NOT NULL,
    incremental_value text DEFAULT ''::text NOT NULL,
    incremental_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    incremental_pending text DEFAULT ''::text NOT NULL,
    barriers text DEFAULT ''::text NOT NULL,
    barriers_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    barriers_pending text DEFAULT ''::text NOT NULL,
    validation_and_stop text DEFAULT ''::text NOT NULL,
    validation_evidence_level character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    validation_pending text DEFAULT ''::text NOT NULL,
    conclusion character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    conclusion_reason text DEFAULT ''::text NOT NULL,
    required_resources text DEFAULT ''::text NOT NULL,
    next_decision_evidence text DEFAULT ''::text NOT NULL,
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    referenced_items jsonb DEFAULT '[]'::jsonb NOT NULL,
    evidence_reviewed_at timestamp(3) with time zone,
    is_finalized boolean DEFAULT false NOT NULL,
    finalized_at timestamp(3) with time zone,
    finalized_by text,
    concept_snapshot jsonb,
    evidence_snapshot jsonb,
    is_demo boolean DEFAULT false NOT NULL,
    benchmark_structured jsonb,
    non_channel_costs jsonb,
    barriers_structured jsonb,
    screening_response jsonb,
    deleted_at timestamp(3) with time zone,
    framework character varying(30) DEFAULT 'nine_module'::character varying NOT NULL,
    topic jsonb,
    current_status jsonb,
    targets jsonb,
    policy_regulation jsonb,
    social_media_volume jsonb,
    scale_status jsonb,
    category_size jsonb,
    competition jsonb,
    brand_share jsonb,
    product_benchmark jsonb,
    benchmark_performance jsonb,
    consumer_insight jsonb,
    consumer_profile jsonb,
    survey_data jsonb,
    opportunity_definition jsonb,
    new_product_definition jsonb,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: intelligence_check_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.intelligence_check_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    run_time timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    run_type character varying(30) NOT NULL,
    status character varying(50) NOT NULL,
    new_count integer DEFAULT 0 NOT NULL,
    updated_count integer DEFAULT 0 NOT NULL,
    duplicate_count integer DEFAULT 0 NOT NULL,
    pending_verification_count integer DEFAULT 0 NOT NULL,
    coverage_gaps text DEFAULT ''::text NOT NULL,
    fail_reason text DEFAULT ''::text NOT NULL,
    duration_ms integer,
    source_count_total integer DEFAULT 0 NOT NULL,
    source_count_success integer DEFAULT 0 NOT NULL,
    source_count_manual integer DEFAULT 0 NOT NULL,
    source_count_failed integer DEFAULT 0 NOT NULL,
    source_count_unadapted integer DEFAULT 0 NOT NULL,
    substantive_change_count integer DEFAULT 0 NOT NULL,
    translation_change_count integer DEFAULT 0 NOT NULL,
    source_maintenance_count integer DEFAULT 0 NOT NULL,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: intelligence_sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.intelligence_sources (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source_name character varying(255) NOT NULL,
    covered_content_types text[] DEFAULT '{}'::text[] NOT NULL,
    access_method character varying(50) DEFAULT 'manual'::character varying NOT NULL,
    access_config jsonb DEFAULT '{}'::jsonb NOT NULL,
    status character varying(30) DEFAULT 'active'::character varying NOT NULL,
    last_success_checkpoint character varying(500),
    last_success_at timestamp(3) with time zone,
    last_failure_at timestamp(3) with time zone,
    last_failure_reason text,
    priority integer DEFAULT 5 NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    region character varying(100) DEFAULT '未知'::character varying NOT NULL,
    source_nature character varying(50) DEFAULT 'industry_media'::character varying NOT NULL,
    html_selector jsonb,
    feed_url character varying(500),
    page_url character varying(500),
    content_scope text DEFAULT ''::text NOT NULL,
    source_id character varying(100),
    publisher character varying(255),
    source_type character varying(50) DEFAULT 'industry_media'::character varying,
    language character varying(50),
    website character varying(500),
    canonical_domain character varying(255),
    feed_format character varying(30),
    list_url character varying(500),
    article_url_pattern character varying(500),
    parser_version character varying(50),
    robots_url character varying(500),
    robots_result text,
    terms_url character varying(500),
    terms_review_status character varying(30) DEFAULT 'pending'::character varying,
    permitted_use_scope character varying(30) DEFAULT 'none'::character varying,
    login_required boolean DEFAULT false,
    paywall_status character varying(30) DEFAULT 'none'::character varying,
    technical_status character varying(30) DEFAULT 'unknown'::character varying,
    extraction_level character varying(30) DEFAULT 'none'::character varying,
    deployment_status character varying(30) DEFAULT 'pending_review'::character varying,
    checked_at timestamp(6) with time zone,
    sample_urls text[] DEFAULT '{}'::text[],
    parser_hints jsonb DEFAULT '{}'::jsonb,
    rate_limit_seconds integer DEFAULT 3,
    food_filter_required boolean DEFAULT false,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: monthly_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.monthly_tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    month_label character varying(20) NOT NULL,
    growth_problem text NOT NULL,
    target_audience text NOT NULL,
    scenarios text NOT NULL,
    time_window character varying(100) NOT NULL,
    priority_categories text NOT NULL,
    priority_channels text NOT NULL,
    price_range character varying(200) NOT NULL,
    available_resources text NOT NULL,
    investment_limit text NOT NULL,
    business_red_lines text NOT NULL,
    exploration_type character varying(50) DEFAULT 'category_upgrade'::character varying NOT NULL,
    target_concept_count integer DEFAULT 10 NOT NULL,
    target_deep_research_count integer DEFAULT 3 NOT NULL,
    special_topic character varying(200),
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    report_summary text DEFAULT ''::text NOT NULL,
    report_snapshot jsonb,
    report_finalized_at timestamp(3) with time zone,
    report_finalized_by character varying(100),
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: opportunity_item_sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opportunity_item_sources (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_id uuid NOT NULL,
    publisher character varying(255) NOT NULL,
    article_title character varying(500) NOT NULL,
    source_url text NOT NULL,
    source_nature character varying(50) DEFAULT 'industry_media'::character varying NOT NULL,
    is_media_relay boolean DEFAULT false NOT NULL,
    report_publish_date date,
    data_statistical_period character varying(200) DEFAULT ''::character varying NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: opportunity_item_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opportunity_item_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_id uuid NOT NULL,
    version integer NOT NULL,
    change_summary text NOT NULL,
    changed_fields text[] DEFAULT '{}'::text[] NOT NULL,
    source_impact character varying(30) DEFAULT 'no_change'::character varying NOT NULL,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text
);


--
-- Name: opportunity_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opportunity_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    stable_code character varying(50) NOT NULL,
    title character varying(500) NOT NULL,
    content_type character varying(50) NOT NULL,
    object_name character varying(255) NOT NULL,
    region character varying(100) DEFAULT '中国'::character varying NOT NULL,
    core_facts text NOT NULL,
    source_name character varying(255) NOT NULL,
    source_url text NOT NULL,
    source_nature character varying(50) DEFAULT 'industry_media'::character varying NOT NULL,
    publish_date date,
    event_date date,
    first_found_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_checked_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_substantive_update_at timestamp(3) with time zone,
    verification_status character varying(30) DEFAULT 'unverified'::character varying NOT NULL,
    unconfirmed_items text DEFAULT ''::text NOT NULL,
    weilong_implication text DEFAULT ''::text NOT NULL,
    event_fingerprint character varying(255),
    region_tags text[] DEFAULT '{}'::text[] NOT NULL,
    audience_tags text[] DEFAULT '{}'::text[] NOT NULL,
    scenario_tags text[] DEFAULT '{}'::text[] NOT NULL,
    category_tags text[] DEFAULT '{}'::text[] NOT NULL,
    flavor_tags text[] DEFAULT '{}'::text[] NOT NULL,
    ingredient_tags text[] DEFAULT '{}'::text[] NOT NULL,
    channel_tags text[] DEFAULT '{}'::text[] NOT NULL,
    price_band_tags text[] DEFAULT '{}'::text[] NOT NULL,
    application_role character varying(50),
    applicable_food text,
    process_limits text,
    ingredient_evidence text,
    domestic_use_verification character varying(30),
    related_item_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    linked_concept_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    deleted_at timestamp(3) with time zone,
    deleted_by text,
    deleted_code character varying(100) DEFAULT ''::character varying NOT NULL,
    data_statistical_period character varying(200) DEFAULT ''::character varying NOT NULL,
    event_region character varying(100) DEFAULT '未知'::character varying NOT NULL,
    is_lead boolean DEFAULT false NOT NULL,
    fetch_attempts integer DEFAULT 0 NOT NULL,
    last_fetch_error text,
    next_retry_at timestamp(3) with time zone,
    event_id character varying(100),
    match_score numeric,
    match_basis text,
    is_demo boolean DEFAULT false NOT NULL,
    manual_edited_fields text[] DEFAULT '{}'::text[] NOT NULL,
    canonical_url character varying(1000),
    deleted_fingerprint character varying(500),
    original_title character varying(500),
    original_core_facts text,
    original_language character varying(50) DEFAULT 'zh-CN'::character varying NOT NULL,
    is_translation_only boolean DEFAULT false NOT NULL,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: proposals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proposals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    category character varying(100) NOT NULL,
    track_name text NOT NULL,
    track_scale text NOT NULL,
    target_segment text NOT NULL,
    segment_size text NOT NULL,
    scene_pitch text NOT NULL,
    product_concept text NOT NULL,
    overseas_benchmark text NOT NULL,
    domestic_competitors text NOT NULL,
    innovation_points text NOT NULL,
    barriers text NOT NULL,
    channel_strategy text NOT NULL,
    compliance_path text NOT NULL,
    assumptions text NOT NULL,
    validation_method text NOT NULL,
    priority_score integer DEFAULT 0 NOT NULL,
    status character varying(50) DEFAULT 'pending'::character varying NOT NULL,
    overseas_benchmark_detail jsonb DEFAULT '[]'::jsonb,
    domestic_competitors_detail jsonb DEFAULT '[]'::jsonb,
    score_dimensions jsonb DEFAULT '{}'::jsonb,
    total_score numeric DEFAULT 0.0 NOT NULL,
    score_grade character varying(10) DEFAULT 'C'::character varying NOT NULL,
    channel_match jsonb DEFAULT '{}'::jsonb,
    industry_analysis jsonb DEFAULT '{}'::jsonb,
    is_demo boolean DEFAULT false NOT NULL,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: trend_signals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trend_signals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(255) NOT NULL,
    source character varying(100) NOT NULL,
    core_data text NOT NULL,
    implication text NOT NULL,
    category character varying(100) NOT NULL,
    is_preset boolean DEFAULT false NOT NULL,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    password_hash text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: validation_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.validation_tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    concept_id uuid NOT NULL,
    deep_research_id uuid,
    version integer DEFAULT 1 NOT NULL,
    title character varying(255) NOT NULL,
    key_hypothesis text NOT NULL,
    evidence_gap text NOT NULL,
    experiment_method character varying(50) NOT NULL,
    method_detail text NOT NULL,
    sample_design text NOT NULL,
    sample_basis text NOT NULL,
    pass_condition text NOT NULL,
    stop_condition text NOT NULL,
    owner character varying(100),
    budget_amount character varying(50),
    budget_currency character varying(10),
    due_date date,
    status character varying(30) DEFAULT 'planned'::character varying NOT NULL,
    result text,
    next_decision text,
    outcome character varying(30),
    started_at timestamp(3) with time zone,
    completed_at timestamp(3) with time zone,
    _created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _created_by text,
    _updated_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    _updated_by text
);


--
-- Name: auto_generation_runs auto_generation_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auto_generation_runs
    ADD CONSTRAINT auto_generation_runs_pkey PRIMARY KEY (id);


--
-- Name: concept_cards concept_cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.concept_cards
    ADD CONSTRAINT concept_cards_pkey PRIMARY KEY (id);


--
-- Name: decision_records decision_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decision_records
    ADD CONSTRAINT decision_records_pkey PRIMARY KEY (id);


--
-- Name: deep_research_reports deep_research_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deep_research_reports
    ADD CONSTRAINT deep_research_reports_pkey PRIMARY KEY (id);


--
-- Name: intelligence_check_runs intelligence_check_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.intelligence_check_runs
    ADD CONSTRAINT intelligence_check_runs_pkey PRIMARY KEY (id);


--
-- Name: intelligence_sources intelligence_sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.intelligence_sources
    ADD CONSTRAINT intelligence_sources_pkey PRIMARY KEY (id);


--
-- Name: monthly_tasks monthly_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.monthly_tasks
    ADD CONSTRAINT monthly_tasks_pkey PRIMARY KEY (id);


--
-- Name: opportunity_item_sources opportunity_item_sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opportunity_item_sources
    ADD CONSTRAINT opportunity_item_sources_pkey PRIMARY KEY (id);


--
-- Name: opportunity_item_versions opportunity_item_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opportunity_item_versions
    ADD CONSTRAINT opportunity_item_versions_pkey PRIMARY KEY (id);


--
-- Name: opportunity_items opportunity_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opportunity_items
    ADD CONSTRAINT opportunity_items_pkey PRIMARY KEY (id);


--
-- Name: proposals proposals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_pkey PRIMARY KEY (id);


--
-- Name: trend_signals trend_signals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trend_signals
    ADD CONSTRAINT trend_signals_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: validation_tasks validation_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.validation_tasks
    ADD CONSTRAINT validation_tasks_pkey PRIMARY KEY (id);


--
-- Name: idx_auto_generation_runs_run_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auto_generation_runs_run_type ON public.auto_generation_runs USING btree (run_type);


--
-- Name: idx_auto_generation_runs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auto_generation_runs_status ON public.auto_generation_runs USING btree (status);


--
-- Name: idx_auto_generation_runs_task_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auto_generation_runs_task_id ON public.auto_generation_runs USING btree (monthly_task_id);


--
-- Name: idx_check_runs_run_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_check_runs_run_time ON public.intelligence_check_runs USING btree (run_time);


--
-- Name: idx_check_runs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_check_runs_status ON public.intelligence_check_runs USING btree (status);


--
-- Name: idx_concept_cards_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_concept_cards_category ON public.concept_cards USING btree (category);


--
-- Name: idx_concept_cards_is_demo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_concept_cards_is_demo ON public.concept_cards USING btree (is_demo);


--
-- Name: idx_concept_cards_screening_result; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_concept_cards_screening_result ON public.concept_cards USING btree (screening_result);


--
-- Name: idx_concept_cards_task_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_concept_cards_task_id ON public.concept_cards USING btree (monthly_task_id);


--
-- Name: idx_decision_records_concept_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_decision_records_concept_id ON public.decision_records USING btree (concept_id);


--
-- Name: idx_decision_records_stage; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_decision_records_stage ON public.decision_records USING btree (stage);


--
-- Name: idx_deep_research_concept_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_deep_research_concept_id ON public.deep_research_reports USING btree (concept_id);


--
-- Name: idx_deep_research_concept_version; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_deep_research_concept_version ON public.deep_research_reports USING btree (concept_id, version);


--
-- Name: idx_deep_research_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_deep_research_status ON public.deep_research_reports USING btree (status);


--
-- Name: idx_intelligence_sources_source_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_intelligence_sources_source_id ON public.intelligence_sources USING btree (source_id);


--
-- Name: idx_monthly_tasks_month_label; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_monthly_tasks_month_label ON public.monthly_tasks USING btree (month_label);


--
-- Name: idx_monthly_tasks_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_monthly_tasks_status ON public.monthly_tasks USING btree (status);


--
-- Name: idx_opp_items_category_tags; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_category_tags ON public.opportunity_items USING gin (category_tags);


--
-- Name: idx_opp_items_channel_tags; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_channel_tags ON public.opportunity_items USING gin (channel_tags);


--
-- Name: idx_opp_items_content_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_content_type ON public.opportunity_items USING btree (content_type);


--
-- Name: idx_opp_items_deleted_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_deleted_at ON public.opportunity_items USING btree (deleted_at);


--
-- Name: idx_opp_items_event_fingerprint; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_opp_items_event_fingerprint ON public.opportunity_items USING btree (event_fingerprint);


--
-- Name: idx_opp_items_flavor_tags; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_flavor_tags ON public.opportunity_items USING gin (flavor_tags);


--
-- Name: idx_opp_items_ingredient_tags; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_ingredient_tags ON public.opportunity_items USING gin (ingredient_tags);


--
-- Name: idx_opp_items_publish_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_publish_date ON public.opportunity_items USING btree (publish_date);


--
-- Name: idx_opp_items_stable_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_opp_items_stable_code ON public.opportunity_items USING btree (stable_code);


--
-- Name: idx_opp_items_verification_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_items_verification_status ON public.opportunity_items USING btree (verification_status);


--
-- Name: idx_opp_sources_item_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_sources_item_id ON public.opportunity_item_sources USING btree (item_id);


--
-- Name: idx_opp_sources_publisher; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_sources_publisher ON public.opportunity_item_sources USING btree (publisher);


--
-- Name: idx_opp_versions_item_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opp_versions_item_id ON public.opportunity_item_versions USING btree (item_id);


--
-- Name: idx_opp_versions_item_version; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_opp_versions_item_version ON public.opportunity_item_versions USING btree (item_id, version);


--
-- Name: idx_opportunity_items_deleted_fingerprint; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opportunity_items_deleted_fingerprint ON public.opportunity_items USING btree (deleted_fingerprint);


--
-- Name: idx_opportunity_items_event_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opportunity_items_event_id ON public.opportunity_items USING btree (event_id);


--
-- Name: idx_opportunity_items_is_demo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_opportunity_items_is_demo ON public.opportunity_items USING btree (is_demo);


--
-- Name: idx_proposals_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proposals_category ON public.proposals USING btree (category);


--
-- Name: idx_proposals_is_demo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proposals_is_demo ON public.proposals USING btree (is_demo);


--
-- Name: idx_proposals_priority_score; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proposals_priority_score ON public.proposals USING btree (priority_score);


--
-- Name: idx_proposals_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proposals_status ON public.proposals USING btree (status);


--
-- Name: idx_trend_signals_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trend_signals_category ON public.trend_signals USING btree (category);


--
-- Name: idx_validation_tasks_concept; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_validation_tasks_concept ON public.validation_tasks USING btree (concept_id);


--
-- Name: idx_validation_tasks_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_validation_tasks_due ON public.validation_tasks USING btree (due_date);


--
-- Name: idx_validation_tasks_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_validation_tasks_status ON public.validation_tasks USING btree (status);


--
-- Name: intelligence_sources_source_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX intelligence_sources_source_name_key ON public.intelligence_sources USING btree (source_name);


--
-- Name: opportunity_items_stable_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX opportunity_items_stable_code_key ON public.opportunity_items USING btree (stable_code);


--
-- Name: users_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email);


--
-- Name: auto_generation_runs auto_generation_runs_monthly_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auto_generation_runs
    ADD CONSTRAINT auto_generation_runs_monthly_task_id_fkey FOREIGN KEY (monthly_task_id) REFERENCES public.monthly_tasks(id) ON DELETE CASCADE;


--
-- Name: concept_cards concept_cards_monthly_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.concept_cards
    ADD CONSTRAINT concept_cards_monthly_task_id_fkey FOREIGN KEY (monthly_task_id) REFERENCES public.monthly_tasks(id) ON DELETE CASCADE;


--
-- Name: decision_records decision_records_concept_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decision_records
    ADD CONSTRAINT decision_records_concept_id_fkey FOREIGN KEY (concept_id) REFERENCES public.concept_cards(id) ON DELETE CASCADE;


--
-- Name: decision_records decision_records_deep_research_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decision_records
    ADD CONSTRAINT decision_records_deep_research_id_fkey FOREIGN KEY (deep_research_id) REFERENCES public.deep_research_reports(id) ON DELETE SET NULL;


--
-- Name: deep_research_reports deep_research_reports_concept_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deep_research_reports
    ADD CONSTRAINT deep_research_reports_concept_id_fkey FOREIGN KEY (concept_id) REFERENCES public.concept_cards(id) ON DELETE CASCADE;


--
-- Name: opportunity_item_sources opportunity_item_sources_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opportunity_item_sources
    ADD CONSTRAINT opportunity_item_sources_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.opportunity_items(id) ON DELETE CASCADE;


--
-- Name: opportunity_item_versions opportunity_item_versions_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opportunity_item_versions
    ADD CONSTRAINT opportunity_item_versions_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.opportunity_items(id) ON DELETE CASCADE;


--
-- Name: validation_tasks validation_tasks_concept_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.validation_tasks
    ADD CONSTRAINT validation_tasks_concept_id_fkey FOREIGN KEY (concept_id) REFERENCES public.concept_cards(id) ON DELETE CASCADE;


--
-- Name: validation_tasks validation_tasks_deep_research_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.validation_tasks
    ADD CONSTRAINT validation_tasks_deep_research_id_fkey FOREIGN KEY (deep_research_id) REFERENCES public.deep_research_reports(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict 9I2e0x9S0kLu80HmtAZeFfFEACoFxD0qBv3zyi5KbIuh6QVmyCCJeSMsyz6yig6

