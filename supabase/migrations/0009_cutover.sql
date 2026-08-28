begin;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.award_status as enum ('pending', 'partial', 'paid');
create type public.loan_status as enum ('open', 'partial', 'repaid');
create type public.borrower_kind as enum ('participant', 'external');
create type public.other_money_kind as enum ('income', 'expense');
create type public.cutover_status as enum (
  'draft',
  'validated',
  'activated',
  'cancelled'
);
create type public.cutover_line_kind as enum (
  'participant_contribution',
  'historical_award',
  'historical_payout',
  'loan_outstanding',
  'historical_other_income',
  'historical_other_expense'
);

-- ---------------------------------------------------------------------------
-- Financial domain tables
-- ---------------------------------------------------------------------------

create table public.contributions (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  participant_id uuid not null,
  amount_pkr public.pkr_amount not null,
  transaction_date date not null,
  reference text check (reference is null or length(reference) <= 120),
  notes text check (notes is null or length(notes) <= 500),
  ledger_entry_id uuid not null,
  cutover_batch_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (ledger_entry_id),
  foreign key (group_id, participant_id)
    references public.participants (group_id, id)
    on delete restrict
);

create index contributions_group_participant_date_idx
  on public.contributions (group_id, participant_id, transaction_date, id);

create index contributions_group_date_idx
  on public.contributions (group_id, transaction_date, id);

create table public.contribution_allocations (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  contribution_id uuid not null,
  obligation_snapshot_id uuid not null,
  position_id uuid not null,
  cycle_id uuid not null,
  amount_pkr public.pkr_amount not null,
  allocation_order smallint not null check (allocation_order > 0),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (contribution_id, obligation_snapshot_id),
  unique (contribution_id, allocation_order),
  foreign key (group_id, contribution_id)
    references public.contributions (group_id, id)
    on delete restrict,
  foreign key (group_id, obligation_snapshot_id)
    references public.cycle_obligation_snapshots (group_id, id)
    on delete restrict,
  foreign key (group_id, position_id)
    references public.share_positions (group_id, id)
    on delete restrict,
  foreign key (group_id, cycle_id)
    references public.cycles (group_id, id)
    on delete restrict
);

create index contribution_allocations_snapshot_idx
  on public.contribution_allocations (obligation_snapshot_id);

create index contribution_allocations_group_cycle_idx
  on public.contribution_allocations (group_id, cycle_id);

create table public.awards (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  cycle_id uuid not null,
  confirmed_on date not null,
  status public.award_status not null default 'pending',
  total_entitlement_pkr public.pkr_amount not null,
  notes text check (notes is null or length(notes) <= 500),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (group_id, cycle_id),
  foreign key (group_id, cycle_id)
    references public.cycles (group_id, id)
    on delete restrict
);

create table public.award_positions (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  award_id uuid not null,
  position_id uuid not null,
  cycle_rate_pkr public.pkr_amount not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (award_id, position_id),
  unique (position_id),
  foreign key (group_id, award_id)
    references public.awards (group_id, id)
    on delete restrict,
  foreign key (group_id, position_id)
    references public.share_positions (group_id, id)
    on delete restrict
);

create table public.award_beneficiaries (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  award_id uuid not null,
  person_id uuid not null,
  participant_id uuid not null,
  entitlement_pkr public.pkr_amount not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (award_id, person_id),
  foreign key (group_id, award_id)
    references public.awards (group_id, id)
    on delete restrict,
  foreign key (group_id, person_id)
    references public.people (group_id, id)
    on delete restrict,
  foreign key (group_id, participant_id)
    references public.participants (group_id, id)
    on delete restrict
);

create index award_beneficiaries_group_person_idx
  on public.award_beneficiaries (group_id, person_id);

create index award_beneficiaries_group_award_idx
  on public.award_beneficiaries (group_id, award_id);

create table public.payouts (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  award_beneficiary_id uuid not null,
  amount_pkr public.pkr_amount not null,
  transaction_date date not null,
  reference text check (reference is null or length(reference) <= 120),
  notes text check (notes is null or length(notes) <= 500),
  ledger_entry_id uuid not null,
  cutover_batch_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (ledger_entry_id),
  foreign key (group_id, award_beneficiary_id)
    references public.award_beneficiaries (group_id, id)
    on delete restrict
);

create index payouts_beneficiary_date_idx
  on public.payouts (award_beneficiary_id, transaction_date);

create index payouts_group_date_idx
  on public.payouts (group_id, transaction_date);

create table public.borrowers (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  kind public.borrower_kind not null,
  person_id uuid not null,
  participant_id uuid,
  archived_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (group_id, person_id),
  foreign key (group_id, person_id)
    references public.people (group_id, id)
    on delete restrict,
  foreign key (group_id, participant_id)
    references public.participants (group_id, id)
    on delete restrict,
  constraint borrowers_participant_kind_check check (
    (kind = 'participant' and participant_id is not null)
    or (kind = 'external' and participant_id is null)
  )
);

create table public.loans (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  borrower_id uuid not null,
  loan_number text not null check (length(btrim(loan_number)) between 1 and 40),
  principal_pkr public.pkr_amount not null,
  disbursed_on date not null,
  status public.loan_status not null default 'open',
  ledger_entry_id uuid not null,
  cutover_batch_id uuid,
  notes text check (notes is null or length(notes) <= 500),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (ledger_entry_id),
  foreign key (group_id, borrower_id)
    references public.borrowers (group_id, id)
    on delete restrict
);

create unique index loans_group_number_lower_uidx
  on public.loans (group_id, lower(loan_number));

create index loans_group_borrower_status_idx
  on public.loans (group_id, borrower_id, status);

create table public.loan_repayments (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  loan_id uuid not null,
  amount_pkr public.pkr_amount not null,
  transaction_date date not null,
  reference text check (reference is null or length(reference) <= 120),
  notes text check (notes is null or length(notes) <= 500),
  ledger_entry_id uuid not null,
  cutover_batch_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (ledger_entry_id),
  foreign key (group_id, loan_id)
    references public.loans (group_id, id)
    on delete restrict
);

create index loan_repayments_loan_date_idx
  on public.loan_repayments (loan_id, transaction_date, id);

create table public.other_transactions (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  kind public.other_money_kind not null,
  amount_pkr public.pkr_amount not null,
  transaction_date date not null,
  reason public.nonblank_text not null,
  reference text check (reference is null or length(reference) <= 120),
  ledger_entry_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (ledger_entry_id)
);

create table public.cutover_batches (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null unique references public.kameti_groups (id) on delete restrict,
  status public.cutover_status not null default 'draft',
  as_of_date date not null,
  declared_physical_cash_pkr public.pkr_nonnegative not null,
  computed_cash_pkr bigint,
  validation_report jsonb,
  input_hash text check (input_hash is null or input_hash ~ '^[0-9a-f]{64}$'),
  validated_at timestamptz,
  validated_by uuid references auth.users (id) on delete restrict,
  activated_at timestamptz,
  activated_by uuid references auth.users (id) on delete restrict,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  constraint cutover_batches_status_timestamps_check check (
    (status <> 'validated' or validated_at is not null)
    and (status <> 'activated' or activated_at is not null)
  )
);

create table public.cutover_lines (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  batch_id uuid not null,
  line_no integer not null check (line_no > 0),
  kind public.cutover_line_kind not null,
  participant_id uuid,
  award_id uuid,
  award_beneficiary_id uuid,
  borrower_id uuid,
  loan_id uuid,
  amount_pkr public.pkr_amount not null,
  effective_date date not null,
  source_reference text check (source_reference is null or length(source_reference) <= 120),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (batch_id, line_no),
  foreign key (group_id, batch_id)
    references public.cutover_batches (group_id, id)
    on delete restrict,
  foreign key (group_id, participant_id)
    references public.participants (group_id, id)
    on delete restrict,
  foreign key (group_id, award_id)
    references public.awards (group_id, id)
    on delete restrict,
  foreign key (group_id, award_beneficiary_id)
    references public.award_beneficiaries (group_id, id)
    on delete restrict,
  foreign key (group_id, borrower_id)
    references public.borrowers (group_id, id)
    on delete restrict,
  foreign key (group_id, loan_id)
    references public.loans (group_id, id)
    on delete restrict
);

create index cutover_lines_batch_idx
  on public.cutover_lines (batch_id, line_no);

-- Deferred FK links between ledger and domain rows.
alter table public.contributions
  add constraint contributions_ledger_entry_fk
  foreign key (group_id, ledger_entry_id)
  references public.ledger_entries (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.payouts
  add constraint payouts_ledger_entry_fk
  foreign key (group_id, ledger_entry_id)
  references public.ledger_entries (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.loans
  add constraint loans_ledger_entry_fk
  foreign key (group_id, ledger_entry_id)
  references public.ledger_entries (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.loan_repayments
  add constraint loan_repayments_ledger_entry_fk
  foreign key (group_id, ledger_entry_id)
  references public.ledger_entries (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.other_transactions
  add constraint other_transactions_ledger_entry_fk
  foreign key (group_id, ledger_entry_id)
  references public.ledger_entries (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.contributions
  add constraint contributions_cutover_batch_fk
  foreign key (group_id, cutover_batch_id)
  references public.cutover_batches (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.payouts
  add constraint payouts_cutover_batch_fk
  foreign key (group_id, cutover_batch_id)
  references public.cutover_batches (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.loans
  add constraint loans_cutover_batch_fk
  foreign key (group_id, cutover_batch_id)
  references public.cutover_batches (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.ledger_entries
  add constraint ledger_entries_contribution_fk
  foreign key (group_id, contribution_id)
  references public.contributions (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.ledger_entries
  add constraint ledger_entries_payout_fk
  foreign key (group_id, payout_id)
  references public.payouts (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.ledger_entries
  add constraint ledger_entries_loan_fk
  foreign key (group_id, loan_id)
  references public.loans (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.ledger_entries
  add constraint ledger_entries_loan_repayment_fk
  foreign key (group_id, loan_repayment_id)
  references public.loan_repayments (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.ledger_entries
  add constraint ledger_entries_other_transaction_fk
  foreign key (group_id, other_transaction_id)
  references public.other_transactions (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.ledger_entries
  add constraint ledger_entries_cutover_batch_fk
  foreign key (group_id, cutover_batch_id)
  references public.cutover_batches (group_id, id)
  on delete restrict
  deferrable initially deferred;

-- ---------------------------------------------------------------------------
-- Session helpers and stub updates
-- ---------------------------------------------------------------------------

create or replace function app_private.allow_cutover_mutation()
returns void
language plpgsql
volatile
set search_path = pg_catalog
as $$
begin
  perform set_config('app.allow_cutover_mutation', 'true', true);
end;
$$;

create or replace function app_private.allow_cash_check_bypass()
returns void
language plpgsql
volatile
set search_path = pg_catalog
as $$
begin
  perform set_config('app.bypass_cash_check', 'true', true);
end;
$$;

create or replace function app_private.activated_cutover_as_of(p_group_id uuid)
returns date
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select batch.as_of_date
  from public.cutover_batches batch
  where batch.group_id = p_group_id
    and batch.status = 'activated'
  limit 1;
$$;

create or replace function app_private.declared_cutover_cash_pkr(p_group_id uuid)
returns table (declared_cutover_cash_pkr bigint)
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select batch.declared_physical_cash_pkr::bigint
  from public.cutover_batches batch
  where batch.group_id = p_group_id
    and batch.status = 'activated'
  limit 1;
$$;

create or replace function app_private.snapshot_allocated_pkr(
  p_snapshot_id uuid
)
returns bigint
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_preview bigint := 0;
begin
  if to_regclass('pg_temp.tmp_cutover_alloc_preview') is not null then
    select coalesce(sum(preview.amount_pkr), 0)::bigint
    into v_preview
    from pg_temp.tmp_cutover_alloc_preview preview
    where preview.obligation_snapshot_id = p_snapshot_id;
  end if;

  return coalesce(
    (
      select sum(allocation.amount_pkr)
      from public.contribution_allocations allocation
      where allocation.obligation_snapshot_id = p_snapshot_id
    ),
    0
  )::bigint + v_preview;
end;
$$;

create or replace function app_private.snapshot_outstanding_pkr(
  p_snapshot_id uuid
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select greatest(
    snapshot.obligation_pkr::bigint
      - app_private.snapshot_allocated_pkr(snapshot.id),
    0::bigint
  )
  from public.cycle_obligation_snapshots snapshot
  where snapshot.id = p_snapshot_id;
$$;

-- Replace kernel helpers without leaving ambiguous overloads.
drop function if exists app_private.validate_business_date(uuid, date, boolean);

create or replace function app_private.validate_business_date(
  p_group_id uuid,
  p_date date,
  p_allow_future boolean default false,
  p_cutover_as_of date default null
)
returns date
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_cutover_as_of date;
begin
  if p_group_id is null or p_date is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'transactionDate');
  end if;

  if not coalesce(p_allow_future, false)
    and p_date > app_private.karachi_today() then
    perform app_private.raise_business_error('FUTURE_DATE', 'transactionDate');
  end if;

  v_cutover_as_of := coalesce(p_cutover_as_of, app_private.activated_cutover_as_of(p_group_id));
  if v_cutover_as_of is not null and p_date < v_cutover_as_of then
    perform app_private.raise_business_error(
      'BEFORE_CUTOVER_DATE',
      'transactionDate'
    );
  end if;

  return p_date;
end;
$$;

drop function if exists app_private.post_ledger_entry(
  uuid,
  uuid,
  public.ledger_kind,
  public.money_direction,
  bigint,
  date,
  text,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid
);

create or replace function app_private.post_ledger_entry(
  p_group_id uuid,
  p_actor_user_id uuid,
  p_kind public.ledger_kind,
  p_direction public.money_direction,
  p_amount_pkr bigint,
  p_transaction_date date,
  p_description text,
  p_idempotency_key uuid,
  p_contribution_id uuid default null,
  p_loan_id uuid default null,
  p_loan_repayment_id uuid default null,
  p_payout_id uuid default null,
  p_other_transaction_id uuid default null,
  p_cutover_batch_id uuid default null,
  p_reversal_id uuid default null,
  p_cutover_as_of date default null,
  p_entry_id uuid default null
)
returns public.ledger_entries
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_entry public.ledger_entries%rowtype;
  v_date date;
  v_entry_id uuid := coalesce(p_entry_id, extensions.gen_random_uuid());
begin
  if p_actor_user_id is null
    or p_idempotency_key is null
    or p_amount_pkr is null
    or p_amount_pkr <= 0
    or length(btrim(coalesce(p_description, ''))) not between 1 and 500 then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  v_date := app_private.validate_business_date(
    p_group_id,
    p_transaction_date,
    false,
    p_cutover_as_of
  );

  if p_direction = 'out'
    and p_kind <> 'reversal'
    and current_setting('app.bypass_cash_check', true) <> 'true' then
    perform app_private.assert_sufficient_cash(p_group_id, p_amount_pkr);
  end if;

  insert into public.ledger_entries (
    id,
    group_id,
    kind,
    direction,
    amount_pkr,
    transaction_date,
    contribution_id,
    loan_id,
    loan_repayment_id,
    payout_id,
    other_transaction_id,
    cutover_batch_id,
    reversal_id,
    description,
    idempotency_key,
    created_by
  )
  values (
    v_entry_id,
    p_group_id,
    p_kind,
    p_direction,
    p_amount_pkr,
    v_date,
    p_contribution_id,
    p_loan_id,
    p_loan_repayment_id,
    p_payout_id,
    p_other_transaction_id,
    p_cutover_batch_id,
    p_reversal_id,
    btrim(p_description),
    p_idempotency_key,
    p_actor_user_id
  )
  returning * into v_entry;

  return v_entry;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shared oldest-first / proportional allocator
-- ---------------------------------------------------------------------------

create or replace function app_private.largest_remainder_split(
  p_amount bigint,
  p_weights jsonb
)
returns jsonb
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  v_item record;
  v_total_weight bigint := 0;
  v_remaining bigint;
  v_allocated bigint := 0;
  v_result jsonb := '[]'::jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_idx integer;
  v_base bigint;
  v_fraction numeric;
  v_pick jsonb;
  v_pick_idx integer;
  v_pick_fraction numeric;
  v_pick_position_id text;
begin
  if p_amount is null or p_amount <= 0 then
    return '[]'::jsonb;
  end if;

  if jsonb_typeof(p_weights) <> 'array' or jsonb_array_length(p_weights) = 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'allocation');
  end if;

  for v_item in
    select
      (element.value ->> 'snapshotId')::uuid as snapshot_id,
      (element.value ->> 'positionId')::uuid as position_id,
      (element.value ->> 'cycleId')::uuid as cycle_id,
      (element.value ->> 'weight')::bigint as weight
    from jsonb_array_elements(p_weights) as element(value)
  loop
    if v_item.weight is null or v_item.weight <= 0 then
      continue;
    end if;
    v_total_weight := v_total_weight + v_item.weight;
  end loop;

  if v_total_weight <= 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'allocation');
  end if;

  v_remaining := p_amount;

  for v_item in
    select
      (element.value ->> 'snapshotId')::uuid as snapshot_id,
      (element.value ->> 'positionId')::uuid as position_id,
      (element.value ->> 'cycleId')::uuid as cycle_id,
      (element.value ->> 'weight')::bigint as weight,
      element.ordinality as ordinality
    from jsonb_array_elements(p_weights) with ordinality as element(value, ordinality)
  loop
    if v_item.weight is null or v_item.weight <= 0 then
      continue;
    end if;

    v_base := (p_amount * v_item.weight) / v_total_weight;
    v_fraction := (p_amount * v_item.weight::numeric) / v_total_weight::numeric - v_base;

    v_rows := v_rows || jsonb_build_object(
      'snapshotId', v_item.snapshot_id,
      'positionId', v_item.position_id,
      'cycleId', v_item.cycle_id,
      'base', v_base,
      'fraction', v_fraction,
      'positionIdText', v_item.position_id::text,
      'ordinality', v_item.ordinality
    );
    v_allocated := v_allocated + v_base;
  end loop;

  v_remaining := p_amount - v_allocated;

  while v_remaining > 0 loop
    v_pick := null;
    v_pick_fraction := -1;
    v_pick_position_id := null;

    for v_idx in 0..jsonb_array_length(v_rows) - 1 loop
      v_fraction := (v_rows -> v_idx ->> 'fraction')::numeric;
      if v_fraction > v_pick_fraction
        or (
          v_fraction = v_pick_fraction
          and (v_rows -> v_idx ->> 'positionIdText') < coalesce(v_pick_position_id, 'z')
        ) then
        v_pick_fraction := v_fraction;
        v_pick := v_rows -> v_idx;
        v_pick_idx := v_idx;
        v_pick_position_id := v_pick ->> 'positionIdText';
      end if;
    end loop;

    if v_pick is null or v_pick_fraction < 0 then
      exit;
    end if;

    v_rows := jsonb_set(
      v_rows,
      array[v_pick_idx::text, 'base'],
      to_jsonb((v_pick ->> 'base')::bigint + 1),
      true
    );
    v_rows := jsonb_set(
      v_rows,
      array[v_pick_idx::text, 'fraction'],
      '-1'::jsonb,
      true
    );
    v_remaining := v_remaining - 1;
  end loop;

  for v_idx in 0..jsonb_array_length(v_rows) - 1 loop
    v_base := (v_rows -> v_idx ->> 'base')::bigint;
    if v_base > 0 then
      v_result := v_result || jsonb_build_object(
        'snapshotId', v_rows -> v_idx -> 'snapshotId',
        'positionId', v_rows -> v_idx -> 'positionId',
        'cycleId', v_rows -> v_idx -> 'cycleId',
        'amountPkr', v_base
      );
    end if;
  end loop;

  return v_result;
end;
$$;

create or replace function app_private.allocate_contribution(
  p_group_id uuid,
  p_contribution_id uuid,
  p_participant_id uuid,
  p_amount_pkr bigint,
  p_actor uuid,
  p_preview_only boolean default false
)
returns integer
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_remaining bigint := p_amount_pkr;
  v_cycle record;
  v_cycle_outstanding bigint;
  v_cycle_pay bigint;
  v_weights jsonb;
  v_split jsonb;
  v_piece jsonb;
  v_order smallint := 0;
  v_total_allocated integer := 0;
begin
  if p_amount_pkr is null or p_amount_pkr <= 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'amountPkr');
  end if;

  if p_preview_only then
    create temporary table if not exists tmp_cutover_alloc_preview (
      obligation_snapshot_id uuid primary key,
      amount_pkr bigint not null
    ) on commit drop;
  end if;

  for v_cycle in
    select
      cycle_row.id as cycle_id,
      cycle_row.cycle_no,
      coalesce(
        sum(app_private.snapshot_outstanding_pkr(snapshot.id)),
        0
      ) as cycle_outstanding
    from public.cycle_obligation_snapshots snapshot
    join public.cycles cycle_row
      on cycle_row.id = snapshot.cycle_id
    where snapshot.group_id = p_group_id
      and snapshot.participant_id = p_participant_id
    group by cycle_row.id, cycle_row.cycle_no
    having coalesce(
      sum(app_private.snapshot_outstanding_pkr(snapshot.id)),
      0
    ) > 0
    order by cycle_row.cycle_no asc, cycle_row.id asc
  loop
    exit when v_remaining <= 0;

    v_cycle_outstanding := v_cycle.cycle_outstanding;
    v_cycle_pay := least(v_remaining, v_cycle_outstanding);

    if v_cycle_pay <= 0 then
      continue;
    end if;

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'snapshotId', snapshot.id,
          'positionId', snapshot.position_id,
          'cycleId', snapshot.cycle_id,
          'weight', app_private.snapshot_outstanding_pkr(snapshot.id)
        )
        order by snapshot.position_id
      ),
      '[]'::jsonb
    )
    into v_weights
    from public.cycle_obligation_snapshots snapshot
    where snapshot.group_id = p_group_id
      and snapshot.cycle_id = v_cycle.cycle_id
      and snapshot.participant_id = p_participant_id
      and app_private.snapshot_outstanding_pkr(snapshot.id) > 0;

    v_split := app_private.largest_remainder_split(v_cycle_pay, v_weights);

    for v_piece in
      select value
      from jsonb_array_elements(v_split)
    loop
      v_order := v_order + 1;

      if p_preview_only then
        insert into pg_temp.tmp_cutover_alloc_preview (
          obligation_snapshot_id,
          amount_pkr
        )
        values (
          (v_piece ->> 'snapshotId')::uuid,
          (v_piece ->> 'amountPkr')::bigint
        )
        on conflict (obligation_snapshot_id) do update
        set amount_pkr = pg_temp.tmp_cutover_alloc_preview.amount_pkr
          + excluded.amount_pkr;
      else
        insert into public.contribution_allocations (
          group_id,
          contribution_id,
          obligation_snapshot_id,
          position_id,
          cycle_id,
          amount_pkr,
          allocation_order,
          created_by
        )
        values (
          p_group_id,
          p_contribution_id,
          (v_piece ->> 'snapshotId')::uuid,
          (v_piece ->> 'positionId')::uuid,
          (v_piece ->> 'cycleId')::uuid,
          (v_piece ->> 'amountPkr')::bigint,
          v_order,
          p_actor
        );
      end if;

      v_total_allocated := v_total_allocated + 1;
    end loop;

    v_remaining := v_remaining - v_cycle_pay;
  end loop;

  if v_remaining > 0 then
    perform app_private.raise_business_error('CONTRIBUTION_EXCEEDS_EXPECTED');
  end if;

  return v_total_allocated;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cutover helpers and execution kernel
-- ---------------------------------------------------------------------------

create or replace function app_private.cutover_batch_payload(p_batch_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select jsonb_build_object(
    'batchId', batch.id,
    'asOfDate', batch.as_of_date,
    'declaredPhysicalCashPkr', batch.declared_physical_cash_pkr::text,
    'lines', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'lineId', line_row.id,
            'lineNo', line_row.line_no,
            'kind', line_row.kind,
            'participantId', line_row.participant_id,
            'amountPkr', line_row.amount_pkr::text,
            'effectiveDate', line_row.effective_date,
            'sourceReference', line_row.source_reference,
            'metadata', line_row.metadata
          )
          order by line_row.line_no, line_row.id
        )
        from public.cutover_lines line_row
        where line_row.batch_id = batch.id
      ),
      '[]'::jsonb
    )
  )
  from public.cutover_batches batch
  where batch.id = p_batch_id;
$$;

create or replace function app_private.cutover_input_hash(p_batch_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select app_private.request_hash(
    app_private.cutover_batch_payload(p_batch_id)
  );
$$;

create or replace function app_private.cutover_award_beneficiary_entitlement(
  p_group_id uuid,
  p_award_id uuid,
  p_person_id uuid
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(beneficiary.entitlement_pkr, 0)::bigint
  from public.award_beneficiaries beneficiary
  where beneficiary.group_id = p_group_id
    and beneficiary.award_id = p_award_id
    and beneficiary.person_id = p_person_id;
$$;

create or replace function app_private.cutover_beneficiary_paid_pkr(
  p_beneficiary_id uuid
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(sum(payout.amount_pkr), 0)::bigint
  from public.payouts payout
  where payout.award_beneficiary_id = p_beneficiary_id;
$$;

create or replace function app_private.cutover_process_award_line(
  p_group_id uuid,
  p_batch public.cutover_batches,
  p_line public.cutover_lines,
  p_actor uuid,
  p_issues jsonb default '[]'::jsonb,
  p_collect_issues boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_group public.kameti_groups%rowtype;
  v_cycle_id uuid;
  v_position_ids uuid[];
  v_position_id uuid;
  v_cycle public.cycles%rowtype;
  v_rate_sum bigint := 0;
  v_position public.share_positions%rowtype;
  v_award_id uuid := extensions.gen_random_uuid();
  v_total_entitlement bigint := 0;
  v_snapshot_rate bigint;
  v_all_cycle record;
begin
  select * into v_group from public.kameti_groups where id = p_group_id;

  begin
    v_cycle_id := (p_line.metadata ->> 'cycleId')::uuid;
  exception
    when invalid_text_representation then
      if p_collect_issues then
        return p_issues || jsonb_build_array(
          jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.cycleId')
        );
      end if;
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.cycleId');
  end;

  if v_cycle_id is null then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.cycleId')
      );
    end if;
    perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.cycleId');
  end if;

  select coalesce(
    array_agg(value::uuid order by ordinality),
    array[]::uuid[]
  )
  into v_position_ids
  from jsonb_array_elements_text(p_line.metadata -> 'positionIds')
    with ordinality as elements(value, ordinality);

  if coalesce(array_length(v_position_ids, 1), 0) = 0 then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.positionIds')
      );
    end if;
    perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.positionIds');
  end if;

  select * into v_cycle
  from public.cycles
  where group_id = p_group_id and id = v_cycle_id;

  if not found then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'NOT_FOUND', 'lineId', p_line.id, 'field', 'metadata.cycleId')
      );
    end if;
    perform app_private.raise_business_error('NOT_FOUND', 'metadata.cycleId');
  end if;

  foreach v_position_id in array v_position_ids loop
    select * into v_position
    from public.share_positions
    where group_id = p_group_id and id = v_position_id;

    if not found then
      if p_collect_issues then
        return p_issues || jsonb_build_array(
          jsonb_build_object('code', 'NOT_FOUND', 'lineId', p_line.id, 'field', 'metadata.positionIds')
        );
      end if;
      perform app_private.raise_business_error('NOT_FOUND', 'metadata.positionIds');
    end if;

    if v_position.status = 'awarded' then
      if p_collect_issues then
        return p_issues || jsonb_build_array(
          jsonb_build_object('code', 'INVALID_STATE', 'lineId', p_line.id, 'field', 'metadata.positionIds')
        );
      end if;
      perform app_private.raise_business_error('INVALID_STATE', 'metadata.positionIds');
    end if;

    for v_all_cycle in
      select cycle_row.id, cycle_row.cycle_no
      from public.cycles cycle_row
      where cycle_row.group_id = p_group_id
      order by cycle_row.cycle_no
    loop
      perform app_private.refresh_planned_snapshot_for_cycle_position(
        p_group_id,
        v_all_cycle.id,
        v_position_id,
        p_actor
      );
    end loop;

    select snapshot.daily_rate_pkr::bigint
    into v_snapshot_rate
    from public.cycle_obligation_snapshots snapshot
    where snapshot.cycle_id = v_cycle_id
      and snapshot.position_id = v_position_id;

    if v_snapshot_rate is null then
      if p_collect_issues then
        return p_issues || jsonb_build_array(
          jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.positionIds')
        );
      end if;
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.positionIds');
    end if;

    v_rate_sum := v_rate_sum + v_snapshot_rate;
  end loop;

  if v_rate_sum <> v_group.full_share_daily_pkr::bigint then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'AWARD_RATE_MISMATCH', 'lineId', p_line.id, 'field', 'metadata.positionIds')
      );
    end if;
    perform app_private.raise_business_error('AWARD_RATE_MISMATCH', 'metadata.positionIds');
  end if;

  select coalesce(sum(snapshot.obligation_pkr), 0)::bigint
  into v_total_entitlement
  from public.cycle_obligation_snapshots snapshot
  where snapshot.group_id = p_group_id
    and snapshot.position_id = any (v_position_ids);

  if v_total_entitlement <= 0 then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.positionIds')
      );
    end if;
    perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.positionIds');
  end if;

  insert into public.awards (
    id,
    group_id,
    cycle_id,
    confirmed_on,
    status,
    total_entitlement_pkr,
    created_by
  )
  values (
    v_award_id,
    p_group_id,
    v_cycle_id,
    p_batch.as_of_date,
    'pending',
    v_total_entitlement,
    p_actor
  );

  foreach v_position_id in array v_position_ids loop
    select snapshot.daily_rate_pkr::bigint
    into v_snapshot_rate
    from public.cycle_obligation_snapshots snapshot
    where snapshot.cycle_id = v_cycle_id
      and snapshot.position_id = v_position_id;

    insert into public.award_positions (
      group_id,
      award_id,
      position_id,
      cycle_rate_pkr,
      created_by
    )
    values (
      p_group_id,
      v_award_id,
      v_position_id,
      v_snapshot_rate,
      p_actor
    );

    update public.share_positions
    set status = 'awarded',
        awarded_cycle_id = v_cycle_id
    where id = v_position_id;
  end loop;

  insert into public.award_beneficiaries (
    group_id,
    award_id,
    person_id,
    participant_id,
    entitlement_pkr,
    created_by
  )
  select
    p_group_id,
    v_award_id,
    participant.person_id,
    min(snapshot.participant_id),
    sum(snapshot.obligation_pkr)::bigint,
    p_actor
  from public.cycle_obligation_snapshots snapshot
  join public.participants participant
    on participant.group_id = snapshot.group_id
    and participant.id = snapshot.participant_id
  where snapshot.group_id = p_group_id
    and snapshot.position_id = any (v_position_ids)
  group by participant.person_id;

  update public.cutover_lines
  set award_id = v_award_id,
      updated_at = clock_timestamp(),
      updated_by = p_actor
  where id = p_line.id;

  return p_issues;
end;
$$;

create or replace function app_private.cutover_validate_award_line(
  p_group_id uuid,
  p_line public.cutover_lines,
  p_collect_issues boolean default false,
  p_issues jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_group public.kameti_groups%rowtype;
  v_cycle_id uuid;
  v_position_ids uuid[];
  v_position_id uuid;
  v_cycle public.cycles%rowtype;
  v_rate_sum bigint := 0;
  v_position public.share_positions%rowtype;
  v_snapshot_rate bigint;
begin
  select * into v_group from public.kameti_groups where id = p_group_id;

  begin
    v_cycle_id := (p_line.metadata ->> 'cycleId')::uuid;
  exception
    when invalid_text_representation then
      if p_collect_issues then
        return p_issues || jsonb_build_array(
          jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.cycleId')
        );
      end if;
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.cycleId');
  end;

  select coalesce(array_agg(value::uuid order by ordinality), array[]::uuid[])
  into v_position_ids
  from jsonb_array_elements_text(p_line.metadata -> 'positionIds')
    with ordinality as elements(value, ordinality);

  if coalesce(array_length(v_position_ids, 1), 0) = 0 then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.positionIds')
      );
    end if;
    perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.positionIds');
  end if;

  select * into v_cycle
  from public.cycles
  where group_id = p_group_id and id = v_cycle_id;

  if not found then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'NOT_FOUND', 'lineId', p_line.id, 'field', 'metadata.cycleId')
      );
    end if;
    perform app_private.raise_business_error('NOT_FOUND', 'metadata.cycleId');
  end if;

  foreach v_position_id in array v_position_ids loop
    select * into v_position
    from public.share_positions
    where group_id = p_group_id and id = v_position_id;

    if not found or v_position.status = 'awarded' then
      if p_collect_issues then
        return p_issues || jsonb_build_array(
          jsonb_build_object('code', 'INVALID_STATE', 'lineId', p_line.id, 'field', 'metadata.positionIds')
        );
      end if;
      perform app_private.raise_business_error('INVALID_STATE', 'metadata.positionIds');
    end if;

    select snapshot.daily_rate_pkr::bigint
    into v_snapshot_rate
    from public.cycle_obligation_snapshots snapshot
    where snapshot.cycle_id = v_cycle_id
      and snapshot.position_id = v_position_id;

    if v_snapshot_rate is null then
      if p_collect_issues then
        return p_issues || jsonb_build_array(
          jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', p_line.id, 'field', 'metadata.positionIds')
        );
      end if;
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.positionIds');
    end if;

    v_rate_sum := v_rate_sum + v_snapshot_rate;
  end loop;

  if v_rate_sum <> v_group.full_share_daily_pkr::bigint then
    if p_collect_issues then
      return p_issues || jsonb_build_array(
        jsonb_build_object('code', 'AWARD_RATE_MISMATCH', 'lineId', p_line.id, 'field', 'metadata.positionIds')
      );
    end if;
    perform app_private.raise_business_error('AWARD_RATE_MISMATCH', 'metadata.positionIds');
  end if;

  return p_issues;
end;
$$;

create or replace function app_private.cutover_person_entitlement_pkr(
  p_group_id uuid,
  p_cycle_id uuid,
  p_person_id uuid
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(sum(snapshot.obligation_pkr), 0)::bigint
  from public.cutover_lines award_line
  cross join lateral jsonb_array_elements_text(
    award_line.metadata -> 'positionIds'
  ) as position_ref(position_id)
  join public.cycle_obligation_snapshots snapshot
    on snapshot.group_id = p_group_id
    and snapshot.position_id = position_ref.position_id::uuid
  join public.participants participant
    on participant.group_id = snapshot.group_id
    and participant.id = snapshot.participant_id
  where award_line.group_id = p_group_id
    and award_line.kind = 'historical_award'
    and award_line.metadata ->> 'cycleId' = p_cycle_id::text
    and participant.person_id = p_person_id;
$$;

create or replace function app_private.cutover_execute(
  p_batch_id uuid,
  p_actor uuid,
  p_dry_run boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_batch public.cutover_batches%rowtype;
  v_group public.kameti_groups%rowtype;
  v_line public.cutover_lines%rowtype;
  v_issues jsonb := '[]'::jsonb;
  v_collect_issues boolean;
  v_incoming bigint := 0;
  v_outgoing bigint := 0;
  v_computed bigint := 0;
  v_difference bigint := 0;
  v_contribution_id uuid;
  v_ledger_id uuid;
  v_payout_id uuid;
  v_loan_id uuid;
  v_other_id uuid;
  v_borrower_id uuid;
  v_award_id uuid;
  v_beneficiary_id uuid;
  v_person_id uuid;
  v_cycle_id uuid;
  v_entitlement bigint;
  v_paid bigint;
  v_loan_number text;
  v_reason text;
  v_alloc_count integer := 0;
  v_award_count integer := 0;
  v_beneficiary_count integer := 0;
  v_loan_count integer := 0;
  v_ledger_count integer := 0;
  v_idempotency uuid;
begin
  v_collect_issues := p_dry_run;

  if not p_dry_run then
    perform app_private.allow_cutover_mutation();
  end if;

  select * into v_batch
  from public.cutover_batches
  where id = p_batch_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'batchId');
  end if;

  select * into v_group
  from public.kameti_groups
  where id = v_batch.group_id
  for update;

  if v_group.status <> 'draft' then
    if p_collect_issues then
      v_issues := v_issues || jsonb_build_array(
        jsonb_build_object('code', 'INVALID_STATE', 'field', 'groupStatus')
      );
    else
      perform app_private.raise_business_error('INVALID_STATE', 'groupStatus');
    end if;
  end if;

  if v_batch.as_of_date > app_private.karachi_today() then
    if p_collect_issues then
      v_issues := v_issues || jsonb_build_array(
        jsonb_build_object('code', 'FUTURE_DATE', 'field', 'asOfDate')
      );
    else
      perform app_private.raise_business_error('FUTURE_DATE', 'asOfDate');
    end if;
  end if;

  if exists (
    select 1
    from public.ledger_entries entry
    where entry.group_id = v_batch.group_id
  ) then
    if p_collect_issues then
      v_issues := v_issues || jsonb_build_array(
        jsonb_build_object('code', 'INVALID_STATE', 'field', 'ledger')
      );
    else
      perform app_private.raise_business_error('INVALID_STATE', 'ledger');
    end if;
  end if;

  -- historical awards first
  for v_line in
    select *
    from public.cutover_lines
    where batch_id = p_batch_id
      and kind = 'historical_award'
    order by line_no
  loop
    if p_dry_run then
      v_issues := app_private.cutover_validate_award_line(
        v_batch.group_id,
        v_line,
        true,
        v_issues
      );
    else
      v_issues := app_private.cutover_process_award_line(
        v_batch.group_id,
        v_batch,
        v_line,
        p_actor,
        v_issues,
        false
      );
    end if;
    v_award_count := v_award_count + 1;
  end loop;

  if p_dry_run then
    select count(distinct participant.person_id)::integer
    into v_beneficiary_count
    from public.cutover_lines award_line
    cross join lateral jsonb_array_elements_text(
      award_line.metadata -> 'positionIds'
    ) as position_ref(position_id)
    join public.cycle_obligation_snapshots snapshot
      on snapshot.group_id = v_batch.group_id
      and snapshot.position_id = position_ref.position_id::uuid
    join public.participants participant
      on participant.group_id = snapshot.group_id
      and participant.id = snapshot.participant_id
    where award_line.batch_id = p_batch_id
      and award_line.kind = 'historical_award';
  else
    select count(*)::integer
    into v_beneficiary_count
    from public.award_beneficiaries beneficiary
    where beneficiary.group_id = v_batch.group_id;
  end if;

  -- validate historical payouts against derived beneficiaries
  for v_line in
    select *
    from public.cutover_lines
    where batch_id = p_batch_id
      and kind = 'historical_payout'
    order by line_no
  loop
    begin
      v_cycle_id := (v_line.metadata ->> 'cycleId')::uuid;
      v_person_id := (v_line.metadata ->> 'personId')::uuid;
    exception
      when invalid_text_representation then
        v_issues := v_issues || jsonb_build_array(
          jsonb_build_object('code', 'VALIDATION_FAILED', 'lineId', v_line.id, 'field', 'metadata')
        );
        continue;
    end;

    select award_row.id
    into v_award_id
    from public.awards award_row
    where award_row.group_id = v_batch.group_id
      and award_row.cycle_id = v_cycle_id;

    if p_dry_run then
      v_entitlement := app_private.cutover_person_entitlement_pkr(
        v_batch.group_id,
        v_cycle_id,
        v_person_id
      );
      if v_entitlement <= 0 then
        v_issues := v_issues || jsonb_build_array(
          jsonb_build_object('code', 'PAYOUT_BENEFICIARY_AMBIGUOUS', 'lineId', v_line.id, 'field', 'metadata.personId')
        );
        continue;
      end if;
      v_paid := 0;
    else
      if v_award_id is null then
        v_issues := v_issues || jsonb_build_array(
          jsonb_build_object('code', 'NOT_FOUND', 'lineId', v_line.id, 'field', 'metadata.cycleId')
        );
        continue;
      end if;

      select beneficiary.id, beneficiary.entitlement_pkr::bigint
      into v_beneficiary_id, v_entitlement
      from public.award_beneficiaries beneficiary
      where beneficiary.award_id = v_award_id
        and beneficiary.person_id = v_person_id;

      if v_beneficiary_id is null then
        v_issues := v_issues || jsonb_build_array(
          jsonb_build_object('code', 'PAYOUT_BENEFICIARY_AMBIGUOUS', 'lineId', v_line.id, 'field', 'metadata.personId')
        );
        continue;
      end if;

      v_paid := app_private.cutover_beneficiary_paid_pkr(v_beneficiary_id);
    end if;

    if v_line.amount_pkr::bigint + v_paid > v_entitlement then
      v_issues := v_issues || jsonb_build_array(
        jsonb_build_object('code', 'PAYOUT_EXCEEDS_ENTITLEMENT', 'lineId', v_line.id, 'field', 'amountPkr')
      );
    end if;
  end loop;

  if v_collect_issues and jsonb_array_length(v_issues) > 0 then
    return jsonb_build_object(
      'valid', false,
      'issues', v_issues,
      'computedCashPkr', '0',
      'differencePkr', '0',
      'preview', jsonb_build_object(
        'contributionAllocations', 0,
        'awards', v_award_count,
        'beneficiaries', v_beneficiary_count,
        'loans', 0,
        'ledgerEntries', 0
      )
    );
  elsif not v_collect_issues and jsonb_array_length(v_issues) > 0 then
    perform app_private.raise_business_error((v_issues -> 0 ->> 'code'));
  end if;

  if p_dry_run then
    drop table if exists pg_temp.tmp_cutover_alloc_preview;
    create temporary table tmp_cutover_alloc_preview (
      obligation_snapshot_id uuid primary key,
      amount_pkr bigint not null
    ) on commit drop;
  end if;

  -- incoming: contributions
  for v_line in
    select *
    from public.cutover_lines
    where batch_id = p_batch_id
      and kind = 'participant_contribution'
    order by line_no
  loop
    if v_line.participant_id is null then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'participantId');
    end if;

    if p_dry_run then
      v_alloc_count := v_alloc_count + app_private.allocate_contribution(
        v_batch.group_id,
        extensions.gen_random_uuid(),
        v_line.participant_id,
        v_line.amount_pkr::bigint,
        p_actor,
        true
      );
      v_incoming := v_incoming + v_line.amount_pkr::bigint;
      continue;
    end if;

    v_contribution_id := extensions.gen_random_uuid();
    v_ledger_id := extensions.gen_random_uuid();
    v_idempotency := extensions.gen_random_uuid();

    insert into public.contributions (
      id,
      group_id,
      participant_id,
      amount_pkr,
      transaction_date,
      reference,
      ledger_entry_id,
      cutover_batch_id,
      created_by
    )
    values (
      v_contribution_id,
      v_batch.group_id,
      v_line.participant_id,
      v_line.amount_pkr,
      v_batch.as_of_date,
      v_line.source_reference,
      v_ledger_id,
      v_batch.id,
      p_actor
    );

    v_alloc_count := v_alloc_count + app_private.allocate_contribution(
      v_batch.group_id,
      v_contribution_id,
      v_line.participant_id,
      v_line.amount_pkr::bigint,
      p_actor
    );

    perform app_private.post_ledger_entry(
      v_batch.group_id,
      p_actor,
      'contribution',
      'in',
      v_line.amount_pkr::bigint,
      v_batch.as_of_date,
      coalesce(v_line.source_reference, 'Cutover contribution'),
      v_idempotency,
      v_contribution_id,
      null,
      null,
      null,
      null,
      null,
      null,
      v_batch.as_of_date,
      v_ledger_id
    );

    v_incoming := v_incoming + v_line.amount_pkr::bigint;
    v_ledger_count := v_ledger_count + 1;
  end loop;

  if p_dry_run then
    select
      coalesce(sum(
        case
          when line_row.kind = 'historical_other_income'
            then line_row.amount_pkr::bigint
          else 0
        end
      ), 0),
      coalesce(sum(
        case
          when line_row.kind = 'historical_payout'
            then line_row.amount_pkr::bigint
          else 0
        end
      ), 0),
      coalesce(sum(
        case
          when line_row.kind = 'loan_outstanding'
            then line_row.amount_pkr::bigint
          else 0
        end
      ), 0),
      coalesce(sum(
        case
          when line_row.kind = 'historical_other_expense'
            then line_row.amount_pkr::bigint
          else 0
        end
      ), 0),
      coalesce(sum(
        case when line_row.kind = 'loan_outstanding' then 1 else 0 end
      ), 0)::integer,
      count(*)::integer
    into
      v_entitlement,
      v_paid,
      v_loan_number,
      v_reason,
      v_loan_count,
      v_ledger_count
    from public.cutover_lines line_row
    where line_row.batch_id = p_batch_id;

    v_incoming := v_incoming + v_entitlement;
    v_outgoing := v_paid + v_loan_number::bigint + v_reason::bigint;

    v_computed := v_incoming - v_outgoing;
    v_difference := v_computed - v_batch.declared_physical_cash_pkr::bigint;

    if v_difference <> 0 then
      return jsonb_build_object(
        'valid', false,
        'issues', v_issues || jsonb_build_array(
          jsonb_build_object('code', 'CUTOVER_MISMATCH', 'field', 'declaredPhysicalCashPkr')
        ),
        'computedCashPkr', v_computed::text,
        'differencePkr', v_difference::text,
        'preview', jsonb_build_object(
          'contributionAllocations', v_alloc_count,
          'awards', v_award_count,
          'beneficiaries', v_beneficiary_count,
          'loans', v_loan_count,
          'ledgerEntries', v_ledger_count
        )
      );
    end if;

    return jsonb_build_object(
      'valid', true,
      'issues', v_issues,
      'computedCashPkr', v_computed::text,
      'differencePkr', '0',
      'preview', jsonb_build_object(
        'contributionAllocations', v_alloc_count,
        'awards', v_award_count,
        'beneficiaries', v_beneficiary_count,
        'loans', v_loan_count,
        'ledgerEntries', v_ledger_count
      )
    );
  end if;

  -- incoming: other income
  for v_line in
    select *
    from public.cutover_lines
    where batch_id = p_batch_id
      and kind = 'historical_other_income'
    order by line_no
  loop
    v_reason := btrim(coalesce(v_line.metadata ->> 'reason', ''));
    if length(v_reason) not between 1 and 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.reason');
    end if;

    v_other_id := extensions.gen_random_uuid();
    v_ledger_id := extensions.gen_random_uuid();
    v_idempotency := extensions.gen_random_uuid();

    insert into public.other_transactions (
      id,
      group_id,
      kind,
      amount_pkr,
      transaction_date,
      reason,
      reference,
      ledger_entry_id,
      created_by
    )
    values (
      v_other_id,
      v_batch.group_id,
      'income',
      v_line.amount_pkr,
      v_batch.as_of_date,
      v_reason,
      v_line.source_reference,
      v_ledger_id,
      p_actor
    );

    perform app_private.post_ledger_entry(
      v_batch.group_id,
      p_actor,
      'other_income',
      'in',
      v_line.amount_pkr::bigint,
      v_batch.as_of_date,
      v_reason,
      v_idempotency,
      null,
      null,
      null,
      null,
      v_other_id,
      null,
      null,
      v_batch.as_of_date,
      v_ledger_id
    );

    v_incoming := v_incoming + v_line.amount_pkr::bigint;
    v_ledger_count := v_ledger_count + 1;
  end loop;

  perform app_private.allow_cash_check_bypass();

  -- outgoing: payouts
  for v_line in
    select *
    from public.cutover_lines
    where batch_id = p_batch_id
      and kind = 'historical_payout'
    order by line_no
  loop
    v_cycle_id := (v_line.metadata ->> 'cycleId')::uuid;
    v_person_id := (v_line.metadata ->> 'personId')::uuid;

    select beneficiary.id
    into v_beneficiary_id
    from public.awards award_row
    join public.award_beneficiaries beneficiary
      on beneficiary.award_id = award_row.id
    where award_row.group_id = v_batch.group_id
      and award_row.cycle_id = v_cycle_id
      and beneficiary.person_id = v_person_id;

    v_payout_id := extensions.gen_random_uuid();
    v_ledger_id := extensions.gen_random_uuid();
    v_idempotency := extensions.gen_random_uuid();

    insert into public.payouts (
      id,
      group_id,
      award_beneficiary_id,
      amount_pkr,
      transaction_date,
      reference,
      ledger_entry_id,
      cutover_batch_id,
      created_by
    )
    values (
      v_payout_id,
      v_batch.group_id,
      v_beneficiary_id,
      v_line.amount_pkr,
      v_batch.as_of_date,
      v_line.source_reference,
      v_ledger_id,
      v_batch.id,
      p_actor
    );

    perform app_private.post_ledger_entry(
      v_batch.group_id,
      p_actor,
      'award_payout',
      'out',
      v_line.amount_pkr::bigint,
      v_batch.as_of_date,
      coalesce(v_line.source_reference, 'Cutover payout'),
      v_idempotency,
      null,
      null,
      null,
      v_payout_id,
      null,
      null,
      null,
      v_batch.as_of_date,
      v_ledger_id
    );

    v_outgoing := v_outgoing + v_line.amount_pkr::bigint;
    v_ledger_count := v_ledger_count + 1;
  end loop;

  -- outgoing: net loan principals
  for v_line in
    select *
    from public.cutover_lines
    where batch_id = p_batch_id
      and kind = 'loan_outstanding'
    order by line_no
  loop
    if v_line.participant_id is not null then
      select participant.person_id
      into v_person_id
      from public.participants participant
      where participant.group_id = v_batch.group_id
        and participant.id = v_line.participant_id;

      if v_person_id is null then
        perform app_private.raise_business_error('NOT_FOUND', 'participantId');
      end if;

      select borrower.id
      into v_borrower_id
      from public.borrowers borrower
      where borrower.group_id = v_batch.group_id
        and borrower.person_id = v_person_id;

      if v_borrower_id is null then
        insert into public.borrowers (
          group_id,
          kind,
          person_id,
          participant_id,
          created_by,
          updated_by
        )
        values (
          v_batch.group_id,
          'participant',
          v_person_id,
          v_line.participant_id,
          p_actor,
          p_actor
        )
        returning id into v_borrower_id;
      end if;

      v_loan_number := coalesce(
        nullif(btrim(v_line.metadata ->> 'loanNumber'), ''),
        'P-' || v_line.participant_id::text
      );
    else
      begin
        v_person_id := (v_line.metadata ->> 'personId')::uuid;
      exception
        when invalid_text_representation then
          perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.personId');
      end;

      v_loan_number := btrim(coalesce(v_line.metadata ->> 'loanNumber', ''));
      if length(v_loan_number) not between 1 and 40 then
        perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.loanNumber');
      end if;

      select borrower.id
      into v_borrower_id
      from public.borrowers borrower
      where borrower.group_id = v_batch.group_id
        and borrower.person_id = v_person_id;

      if v_borrower_id is null then
        insert into public.borrowers (
          group_id,
          kind,
          person_id,
          participant_id,
          created_by,
          updated_by
        )
        values (
          v_batch.group_id,
          'external',
          v_person_id,
          null,
          p_actor,
          p_actor
        )
        returning id into v_borrower_id;
      end if;
    end if;

    v_loan_id := extensions.gen_random_uuid();
    v_ledger_id := extensions.gen_random_uuid();
    v_idempotency := extensions.gen_random_uuid();

    insert into public.loans (
      id,
      group_id,
      borrower_id,
      loan_number,
      principal_pkr,
      disbursed_on,
      status,
      ledger_entry_id,
      cutover_batch_id,
      created_by
    )
    values (
      v_loan_id,
      v_batch.group_id,
      v_borrower_id,
      v_loan_number,
      v_line.amount_pkr,
      v_batch.as_of_date,
      'open',
      v_ledger_id,
      v_batch.id,
      p_actor
    );

    perform app_private.post_ledger_entry(
      v_batch.group_id,
      p_actor,
      'loan_disbursement',
      'out',
      v_line.amount_pkr::bigint,
      v_batch.as_of_date,
      coalesce(v_line.source_reference, 'Cutover loan outstanding'),
      v_idempotency,
      null,
      v_loan_id,
      null,
      null,
      null,
      null,
      null,
      v_batch.as_of_date,
      v_ledger_id
    );

    v_outgoing := v_outgoing + v_line.amount_pkr::bigint;
    v_loan_count := v_loan_count + 1;
    v_ledger_count := v_ledger_count + 1;
  end loop;

  -- outgoing: other expense
  for v_line in
    select *
    from public.cutover_lines
    where batch_id = p_batch_id
      and kind = 'historical_other_expense'
    order by line_no
  loop
    v_reason := btrim(coalesce(v_line.metadata ->> 'reason', ''));
    if length(v_reason) not between 1 and 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.reason');
    end if;

    v_other_id := extensions.gen_random_uuid();
    v_ledger_id := extensions.gen_random_uuid();
    v_idempotency := extensions.gen_random_uuid();

    insert into public.other_transactions (
      id,
      group_id,
      kind,
      amount_pkr,
      transaction_date,
      reason,
      reference,
      ledger_entry_id,
      created_by
    )
    values (
      v_other_id,
      v_batch.group_id,
      'expense',
      v_line.amount_pkr,
      v_batch.as_of_date,
      v_reason,
      v_line.source_reference,
      v_ledger_id,
      p_actor
    );

    perform app_private.post_ledger_entry(
      v_batch.group_id,
      p_actor,
      'other_expense',
      'out',
      v_line.amount_pkr::bigint,
      v_batch.as_of_date,
      v_reason,
      v_idempotency,
      null,
      null,
      null,
      null,
      v_other_id,
      null,
      null,
      v_batch.as_of_date,
      v_ledger_id
    );

    v_outgoing := v_outgoing + v_line.amount_pkr::bigint;
    v_ledger_count := v_ledger_count + 1;
  end loop;

  v_computed := v_incoming - v_outgoing;
  v_difference := v_computed - v_batch.declared_physical_cash_pkr::bigint;

  if v_difference <> 0 then
    if p_collect_issues then
      return jsonb_build_object(
        'valid', false,
        'issues', v_issues || jsonb_build_array(
          jsonb_build_object('code', 'CUTOVER_MISMATCH', 'field', 'declaredPhysicalCashPkr')
        ),
        'computedCashPkr', v_computed::text,
        'differencePkr', v_difference::text,
        'preview', jsonb_build_object(
          'contributionAllocations', v_alloc_count,
          'awards', v_award_count,
          'beneficiaries', v_beneficiary_count,
          'loans', v_loan_count,
          'ledgerEntries', v_ledger_count
        )
      );
    end if;
    perform app_private.raise_business_error('CUTOVER_MISMATCH', 'declaredPhysicalCashPkr');
  end if;

  return jsonb_build_object(
    'valid', true,
    'issues', v_issues,
    'computedCashPkr', v_computed::text,
    'differencePkr', '0',
    'preview', jsonb_build_object(
      'contributionAllocations', v_alloc_count,
      'awards', v_award_count,
      'beneficiaries', v_beneficiary_count,
      'loans', v_loan_count,
      'ledgerEntries', v_ledger_count
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Immutability and deferred allocation checks
-- ---------------------------------------------------------------------------

create or replace function app_private.prevent_cutover_batch_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if current_setting('app.allow_cutover_mutation', true) = 'true' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
  return null;
end;
$$;

create or replace function app_private.prevent_cutover_line_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if current_setting('app.allow_cutover_mutation', true) = 'true' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
  return null;
end;
$$;

create trigger contributions_immutable_update
before update on public.contributions
for each row execute function app_private.prevent_financial_mutation();

create trigger contributions_immutable_delete
before delete on public.contributions
for each row execute function app_private.prevent_financial_mutation();

create trigger contribution_allocations_immutable_update
before update on public.contribution_allocations
for each row execute function app_private.prevent_financial_mutation();

create trigger contribution_allocations_immutable_delete
before delete on public.contribution_allocations
for each row execute function app_private.prevent_financial_mutation();

create trigger awards_immutable_update
before update on public.awards
for each row execute function app_private.prevent_financial_mutation();

create trigger awards_immutable_delete
before delete on public.awards
for each row execute function app_private.prevent_financial_mutation();

create trigger award_positions_immutable_update
before update on public.award_positions
for each row execute function app_private.prevent_financial_mutation();

create trigger award_positions_immutable_delete
before delete on public.award_positions
for each row execute function app_private.prevent_financial_mutation();

create trigger award_beneficiaries_immutable_update
before update on public.award_beneficiaries
for each row execute function app_private.prevent_financial_mutation();

create trigger award_beneficiaries_immutable_delete
before delete on public.award_beneficiaries
for each row execute function app_private.prevent_financial_mutation();

create trigger payouts_immutable_update
before update on public.payouts
for each row execute function app_private.prevent_financial_mutation();

create trigger payouts_immutable_delete
before delete on public.payouts
for each row execute function app_private.prevent_financial_mutation();

create trigger loans_immutable_update
before update on public.loans
for each row execute function app_private.prevent_financial_mutation();

create trigger loans_immutable_delete
before delete on public.loans
for each row execute function app_private.prevent_financial_mutation();

create trigger loan_repayments_immutable_update
before update on public.loan_repayments
for each row execute function app_private.prevent_financial_mutation();

create trigger loan_repayments_immutable_delete
before delete on public.loan_repayments
for each row execute function app_private.prevent_financial_mutation();

create trigger other_transactions_immutable_update
before update on public.other_transactions
for each row execute function app_private.prevent_financial_mutation();

create trigger other_transactions_immutable_delete
before delete on public.other_transactions
for each row execute function app_private.prevent_financial_mutation();

create trigger cutover_batches_immutable_update
before update on public.cutover_batches
for each row execute function app_private.prevent_cutover_batch_mutation();

create trigger cutover_batches_immutable_delete
before delete on public.cutover_batches
for each row execute function app_private.prevent_cutover_batch_mutation();

create trigger cutover_lines_immutable_update
before update on public.cutover_lines
for each row execute function app_private.prevent_cutover_line_mutation();

create trigger cutover_lines_immutable_delete
before delete on public.cutover_lines
for each row execute function app_private.prevent_cutover_line_mutation();

create or replace function app_private.validate_contribution_allocations()
returns trigger
language plpgsql
set search_path = pg_catalog, public, app_private
as $$
declare
  v_contribution public.contributions%rowtype;
  v_total bigint;
  v_snapshot public.cycle_obligation_snapshots%rowtype;
begin
  select * into v_contribution
  from public.contributions
  where id = coalesce(new.contribution_id, old.contribution_id);

  select coalesce(sum(amount_pkr), 0)
  into v_total
  from public.contribution_allocations
  where contribution_id = v_contribution.id;

  if v_total <> v_contribution.amount_pkr::bigint then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'allocation');
  end if;

  for v_snapshot in
    select snapshot.*
    from public.contribution_allocations allocation
    join public.cycle_obligation_snapshots snapshot
      on snapshot.id = allocation.obligation_snapshot_id
    where allocation.contribution_id = v_contribution.id
  loop
    if app_private.snapshot_allocated_pkr(v_snapshot.id)
      > v_snapshot.obligation_pkr::bigint then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'allocation');
    end if;

    if v_snapshot.participant_id <> v_contribution.participant_id then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'allocation');
    end if;
  end loop;

  return null;
end;
$$;

create constraint trigger contribution_allocations_validate_totals
after insert or update or delete on public.contribution_allocations
deferrable initially deferred
for each row execute function app_private.validate_contribution_allocations();

-- ---------------------------------------------------------------------------
-- Cutover RPCs
-- ---------------------------------------------------------------------------

create or replace function public.rpc_create_cutover_draft(
  p_group_id uuid,
  p_as_of_date date,
  p_declared_physical_cash_pkr bigint,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_group public.kameti_groups%rowtype;
  v_existing_after jsonb;
  v_batch public.cutover_batches%rowtype;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  if p_declared_physical_cash_pkr is null or p_declared_physical_cash_pkr < 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'declaredPhysicalCashPkr');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json
  into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'cutover.draft_created'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select * into v_group
  from public.kameti_groups
  where id = p_group_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  if v_group.status <> 'draft' then
    perform app_private.raise_business_error('INVALID_STATE', 'groupStatus');
  end if;

  if exists (
    select 1 from public.ledger_entries entry where entry.group_id = p_group_id
  ) then
    perform app_private.raise_business_error('INVALID_STATE', 'ledger');
  end if;

  if exists (
    select 1 from public.cutover_batches batch where batch.group_id = p_group_id
  ) then
    perform app_private.raise_business_error('INVALID_STATE', 'batchId');
  end if;

  if p_as_of_date is null or p_as_of_date > app_private.karachi_today() then
    perform app_private.raise_business_error('FUTURE_DATE', 'asOfDate');
  end if;

  perform app_private.allow_cutover_mutation();

  insert into public.cutover_batches (
    group_id,
    status,
    as_of_date,
    declared_physical_cash_pkr,
    created_by,
    updated_by
  )
  values (
    p_group_id,
    'draft',
    p_as_of_date,
    p_declared_physical_cash_pkr,
    v_actor,
    v_actor
  )
  returning * into v_batch;

  insert into public.configuration_audit_events (
    group_id,
    actor_user_id,
    event_type,
    entity_table,
    entity_id,
    before_json,
    after_json,
    request_id
  )
  values (
    p_group_id,
    v_actor,
    'cutover.draft_created',
    'cutover_batches',
    v_batch.id,
    null,
    jsonb_build_object(
      'batchId', v_batch.id,
      'version', v_batch.version,
      'asOfDate', v_batch.as_of_date,
      'declaredPhysicalCashPkr', v_batch.declared_physical_cash_pkr::text,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'batchId', v_batch.id,
    'version', v_batch.version,
    'asOfDate', v_batch.as_of_date,
    'declaredPhysicalCashPkr', v_batch.declared_physical_cash_pkr::text,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_upsert_cutover_line(
  p_group_id uuid,
  p_batch_id uuid,
  p_line_id uuid,
  p_line_kind public.cutover_line_kind,
  p_amount_pkr bigint,
  p_effective_date date,
  p_participant_id uuid,
  p_source_reference text,
  p_metadata jsonb,
  p_expected_batch_version integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_batch public.cutover_batches%rowtype;
  v_line public.cutover_lines%rowtype;
  v_existing_after jsonb;
  v_line_no integer;
  v_reason text;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'cutover.line_upserted'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select * into v_batch
  from public.cutover_batches
  where group_id = p_group_id and id = p_batch_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'batchId');
  end if;

  if v_batch.status not in ('draft', 'validated') then
    perform app_private.raise_business_error('INVALID_STATE', 'batchId');
  end if;

  if p_expected_batch_version is null
    or p_expected_batch_version <> v_batch.version then
    perform app_private.raise_business_error('STALE_VERSION', 'expectedBatchVersion');
  end if;

  if p_amount_pkr is null or p_amount_pkr <= 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'amountPkr');
  end if;

  if p_effective_date is null or p_effective_date > v_batch.as_of_date then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'effectiveDate');
  end if;

  if p_line_kind = 'participant_contribution' and p_participant_id is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'participantId');
  end if;

  if p_line_kind = 'historical_award' then
    if p_participant_id is not null
      or (p_metadata ->> 'cycleId') is null
      or jsonb_typeof(p_metadata -> 'positionIds') <> 'array'
      or jsonb_array_length(p_metadata -> 'positionIds') = 0 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata');
    end if;
  end if;

  if p_line_kind = 'historical_payout' then
    if (p_metadata ->> 'cycleId') is null or (p_metadata ->> 'personId') is null then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata');
    end if;
  end if;

  if p_line_kind = 'loan_outstanding' then
    if p_participant_id is null
      and (
        (p_metadata ->> 'personId') is null
        or length(btrim(coalesce(p_metadata ->> 'loanNumber', ''))) not between 1 and 40
      ) then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata');
    end if;
  end if;

  if p_line_kind in ('historical_other_income', 'historical_other_expense') then
    v_reason := btrim(coalesce(p_metadata ->> 'reason', ''));
    if length(v_reason) not between 1 and 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'metadata.reason');
    end if;
  end if;

  perform app_private.allow_cutover_mutation();

  if p_line_id is null then
    select coalesce(max(line_row.line_no), 0) + 1
    into v_line_no
    from public.cutover_lines line_row
    where line_row.batch_id = p_batch_id;

    insert into public.cutover_lines (
      group_id,
      batch_id,
      line_no,
      kind,
      participant_id,
      amount_pkr,
      effective_date,
      source_reference,
      metadata,
      created_by,
      updated_by
    )
    values (
      p_group_id,
      p_batch_id,
      v_line_no,
      p_line_kind,
      p_participant_id,
      p_amount_pkr,
      p_effective_date,
      p_source_reference,
      coalesce(p_metadata, '{}'::jsonb),
      v_actor,
      v_actor
    )
    returning * into v_line;
  else
    update public.cutover_lines
    set kind = p_line_kind,
        participant_id = p_participant_id,
        amount_pkr = p_amount_pkr,
        effective_date = p_effective_date,
        source_reference = p_source_reference,
        metadata = coalesce(p_metadata, '{}'::jsonb),
        updated_at = clock_timestamp(),
        updated_by = v_actor
    where id = p_line_id
      and batch_id = p_batch_id
      and group_id = p_group_id
    returning * into v_line;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND', 'lineId');
    end if;
  end if;

  update public.cutover_batches
  set status = 'draft',
      validation_report = null,
      input_hash = null,
      validated_at = null,
      validated_by = null,
      computed_cash_pkr = null,
      version = version + 1,
      updated_at = clock_timestamp(),
      updated_by = v_actor
  where id = p_batch_id
  returning * into v_batch;

  insert into public.configuration_audit_events (
    group_id,
    actor_user_id,
    event_type,
    entity_table,
    entity_id,
    before_json,
    after_json,
    request_id
  )
  values (
    p_group_id,
    v_actor,
    'cutover.line_upserted',
    'cutover_lines',
    v_line.id,
    null,
    jsonb_build_object(
      'lineId', v_line.id,
      'batchId', v_batch.id,
      'version', v_batch.version,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'lineId', v_line.id,
    'batchId', v_batch.id,
    'version', v_batch.version,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_delete_cutover_line(
  p_group_id uuid,
  p_batch_id uuid,
  p_line_id uuid,
  p_expected_batch_version integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_batch public.cutover_batches%rowtype;
  v_existing_after jsonb;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'cutover.line_deleted'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select * into v_batch
  from public.cutover_batches
  where group_id = p_group_id and id = p_batch_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'batchId');
  end if;

  if v_batch.status <> 'draft' then
    perform app_private.raise_business_error('INVALID_STATE', 'batchId');
  end if;

  if p_expected_batch_version is null
    or p_expected_batch_version <> v_batch.version then
    perform app_private.raise_business_error('STALE_VERSION', 'expectedBatchVersion');
  end if;

  perform app_private.allow_cutover_mutation();

  delete from public.cutover_lines
  where id = p_line_id
    and batch_id = p_batch_id
    and group_id = p_group_id;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'lineId');
  end if;

  update public.cutover_batches
  set status = 'draft',
      validation_report = null,
      input_hash = null,
      validated_at = null,
      validated_by = null,
      computed_cash_pkr = null,
      version = version + 1,
      updated_at = clock_timestamp(),
      updated_by = v_actor
  where id = p_batch_id
  returning * into v_batch;

  insert into public.configuration_audit_events (
    group_id,
    actor_user_id,
    event_type,
    entity_table,
    entity_id,
    before_json,
    after_json,
    request_id
  )
  values (
    p_group_id,
    v_actor,
    'cutover.line_deleted',
    'cutover_lines',
    p_line_id,
    null,
    jsonb_build_object(
      'lineId', p_line_id,
      'batchId', v_batch.id,
      'version', v_batch.version,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'lineId', p_line_id,
    'batchId', v_batch.id,
    'version', v_batch.version,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_validate_cutover(
  p_group_id uuid,
  p_batch_id uuid,
  p_expected_version integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_batch public.cutover_batches%rowtype;
  v_existing_after jsonb;
  v_result jsonb;
  v_input_hash text;
  v_report jsonb;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'cutover.validated'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select * into v_batch
  from public.cutover_batches
  where group_id = p_group_id and id = p_batch_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'batchId');
  end if;

  if p_expected_version is null or p_expected_version <> v_batch.version then
    perform app_private.raise_business_error('STALE_VERSION', 'expectedVersion');
  end if;

  if v_batch.status = 'activated' then
    perform app_private.raise_business_error('CUTOVER_ALREADY_ACTIVATED');
  end if;

  v_input_hash := app_private.cutover_input_hash(p_batch_id);

  begin
    v_result := app_private.cutover_execute(p_batch_id, v_actor, true);
  exception
    when sqlstate 'P0001' then
      v_result := jsonb_build_object(
        'valid', false,
        'issues', jsonb_build_array(
          jsonb_build_object('code', sqlerrm)
        ),
        'computedCashPkr', '0',
        'differencePkr', '0',
        'preview', jsonb_build_object(
          'contributionAllocations', 0,
          'awards', 0,
          'beneficiaries', 0,
          'loans', 0,
          'ledgerEntries', 0
        )
      );
  end;

  v_report := jsonb_build_object(
    'batchId', v_batch.id,
    'valid', coalesce((v_result ->> 'valid')::boolean, false),
    'inputHash', v_input_hash,
    'declaredCashPkr', v_batch.declared_physical_cash_pkr::text,
    'computedCashPkr', coalesce(v_result ->> 'computedCashPkr', '0'),
    'differencePkr', coalesce(v_result ->> 'differencePkr', '0'),
    'issues', coalesce(v_result -> 'issues', '[]'::jsonb),
    'preview', coalesce(
      v_result -> 'preview',
      jsonb_build_object(
        'contributionAllocations', 0,
        'awards', 0,
        'beneficiaries', 0,
        'loans', 0,
        'ledgerEntries', 0
      )
    )
  );

  perform app_private.allow_cutover_mutation();

  if (v_report ->> 'valid')::boolean then
    update public.cutover_batches
    set status = 'validated',
        computed_cash_pkr = (v_report ->> 'computedCashPkr')::bigint,
        validation_report = v_report,
        input_hash = v_input_hash,
        validated_at = clock_timestamp(),
        validated_by = v_actor,
        version = version + 1,
        updated_at = clock_timestamp(),
        updated_by = v_actor
    where id = p_batch_id
    returning * into v_batch;
  else
    update public.cutover_batches
    set status = 'draft',
        computed_cash_pkr = nullif(v_report ->> 'computedCashPkr', '0')::bigint,
        validation_report = v_report,
        input_hash = null,
        validated_at = null,
        validated_by = null,
        version = version + 1,
        updated_at = clock_timestamp(),
        updated_by = v_actor
    where id = p_batch_id
    returning * into v_batch;
  end if;

  insert into public.configuration_audit_events (
    group_id,
    actor_user_id,
    event_type,
    entity_table,
    entity_id,
    before_json,
    after_json,
    request_id
  )
  values (
    p_group_id,
    v_actor,
    'cutover.validated',
    'cutover_batches',
    v_batch.id,
    null,
    v_report || jsonb_build_object(
      'version', v_batch.version,
      'replayed', false
    ),
    p_idempotency_key
  );

  return v_report || jsonb_build_object(
    'version', v_batch.version,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_activate_cutover(
  p_group_id uuid,
  p_batch_id uuid,
  p_input_hash text,
  p_expected_version integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_batch public.cutover_batches%rowtype;
  v_group public.kameti_groups%rowtype;
  v_idempotency jsonb;
  v_record_id uuid;
  v_request_hash text;
  v_result jsonb;
  v_current_hash text;
  v_cash_after bigint;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  v_request_hash := app_private.request_hash(
    jsonb_build_object(
      'batchId', p_batch_id,
      'inputHash', p_input_hash,
      'expectedVersion', p_expected_version
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'cutover.activate',
    p_idempotency_key,
    v_request_hash
  );

  if v_idempotency ->> 'status' = 'replay' then
    return coalesce(v_idempotency -> 'response', '{}'::jsonb)
      || jsonb_build_object('replayed', true);
  end if;

  v_record_id := (v_idempotency ->> 'recordId')::uuid;

  select * into v_batch
  from public.cutover_batches
  where group_id = p_group_id and id = p_batch_id
  for update;

  if not found then
    perform app_private.idempotency_finish_failure(v_record_id, 'NOT_FOUND');
    perform app_private.raise_business_error('NOT_FOUND', 'batchId');
  end if;

  if v_batch.status = 'activated' then
    perform app_private.idempotency_finish_failure(
      v_record_id,
      'CUTOVER_ALREADY_ACTIVATED'
    );
    perform app_private.raise_business_error('CUTOVER_ALREADY_ACTIVATED');
  end if;

  if v_batch.status <> 'validated' then
    perform app_private.idempotency_finish_failure(v_record_id, 'INVALID_STATE');
    perform app_private.raise_business_error('INVALID_STATE', 'batchId');
  end if;

  if p_expected_version is null or p_expected_version <> v_batch.version then
    perform app_private.idempotency_finish_failure(v_record_id, 'STALE_VERSION');
    perform app_private.raise_business_error('STALE_VERSION', 'expectedVersion');
  end if;

  v_current_hash := app_private.cutover_input_hash(p_batch_id);
  if coalesce(p_input_hash, '') <> v_current_hash
    or coalesce(v_batch.input_hash, '') <> v_current_hash then
    perform app_private.idempotency_finish_failure(v_record_id, 'STALE_VERSION');
    perform app_private.raise_business_error('STALE_VERSION', 'inputHash');
  end if;

  select * into v_group
  from public.kameti_groups
  where id = p_group_id
  for update;

  v_result := app_private.cutover_execute(p_batch_id, v_actor, false);

  if coalesce((v_result ->> 'valid')::boolean, false) is not true then
    perform app_private.idempotency_finish_failure(v_record_id, 'CUTOVER_MISMATCH');
    perform app_private.raise_business_error('CUTOVER_MISMATCH');
  end if;

  perform app_private.allow_cutover_mutation();

  update public.cutover_batches
  set status = 'activated',
      computed_cash_pkr = (v_result ->> 'computedCashPkr')::bigint,
      validation_report = validation_report
        || jsonb_build_object('activated', true),
      activated_at = clock_timestamp(),
      activated_by = v_actor,
      version = version + 1,
      updated_at = clock_timestamp(),
      updated_by = v_actor
  where id = p_batch_id
  returning * into v_batch;

  update public.kameti_groups
  set status = 'active',
      activated_at = clock_timestamp(),
      version = version + 1,
      updated_at = clock_timestamp(),
      updated_by = v_actor
  where id = p_group_id;

  v_cash_after := app_private.current_cash_pkr(p_group_id);

  v_result := jsonb_build_object(
    'batchId', v_batch.id,
    'status', v_batch.status,
    'cashAfterPkr', v_cash_after::text,
    'preview', v_result -> 'preview',
    'replayed', false
  );

  perform app_private.idempotency_finish_success(v_record_id, v_result);

  insert into public.configuration_audit_events (
    group_id,
    actor_user_id,
    event_type,
    entity_table,
    entity_id,
    before_json,
    after_json,
    request_id
  )
  values (
    p_group_id,
    v_actor,
    'cutover.activated',
    'cutover_batches',
    v_batch.id,
    null,
    v_result,
    p_idempotency_key
  );

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Operator read view for activated cutover summary
-- ---------------------------------------------------------------------------

create or replace view public.activated_cutover_summary
with (security_invoker = true)
as
select
  batch.group_id,
  batch.id as batch_id,
  batch.as_of_date,
  batch.declared_physical_cash_pkr,
  batch.computed_cash_pkr,
  batch.activated_at,
  batch.validation_report
from public.cutover_batches batch
where batch.status = 'activated';

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------

alter table public.contributions enable row level security;
alter table public.contributions force row level security;
alter table public.contribution_allocations enable row level security;
alter table public.contribution_allocations force row level security;
alter table public.awards enable row level security;
alter table public.awards force row level security;
alter table public.award_positions enable row level security;
alter table public.award_positions force row level security;
alter table public.award_beneficiaries enable row level security;
alter table public.award_beneficiaries force row level security;
alter table public.payouts enable row level security;
alter table public.payouts force row level security;
alter table public.borrowers enable row level security;
alter table public.borrowers force row level security;
alter table public.loans enable row level security;
alter table public.loans force row level security;
alter table public.loan_repayments enable row level security;
alter table public.loan_repayments force row level security;
alter table public.other_transactions enable row level security;
alter table public.other_transactions force row level security;
alter table public.cutover_batches enable row level security;
alter table public.cutover_batches force row level security;
alter table public.cutover_lines enable row level security;
alter table public.cutover_lines force row level security;

create policy contributions_select_member
on public.contributions for select to authenticated
using (app_private.is_group_member(group_id));

create policy contribution_allocations_select_member
on public.contribution_allocations for select to authenticated
using (app_private.is_group_member(group_id));

create policy awards_select_member
on public.awards for select to authenticated
using (app_private.is_group_member(group_id));

create policy award_positions_select_member
on public.award_positions for select to authenticated
using (app_private.is_group_member(group_id));

create policy award_beneficiaries_select_member
on public.award_beneficiaries for select to authenticated
using (app_private.is_group_member(group_id));

create policy payouts_select_member
on public.payouts for select to authenticated
using (app_private.is_group_member(group_id));

create policy borrowers_select_member
on public.borrowers for select to authenticated
using (app_private.is_group_member(group_id));

create policy loans_select_member
on public.loans for select to authenticated
using (app_private.is_group_member(group_id));

create policy loan_repayments_select_member
on public.loan_repayments for select to authenticated
using (app_private.is_group_member(group_id));

create policy other_transactions_select_member
on public.other_transactions for select to authenticated
using (app_private.is_group_member(group_id));

create policy cutover_batches_select_admin
on public.cutover_batches for select to authenticated
using (
  app_private.has_group_role(group_id, array['admin']::public.app_role[])
);

create policy cutover_lines_select_admin
on public.cutover_lines for select to authenticated
using (
  app_private.has_group_role(group_id, array['admin']::public.app_role[])
);

revoke all on table public.contributions from public, anon, authenticated;
revoke all on table public.contribution_allocations from public, anon, authenticated;
revoke all on table public.awards from public, anon, authenticated;
revoke all on table public.award_positions from public, anon, authenticated;
revoke all on table public.award_beneficiaries from public, anon, authenticated;
revoke all on table public.payouts from public, anon, authenticated;
revoke all on table public.borrowers from public, anon, authenticated;
revoke all on table public.loans from public, anon, authenticated;
revoke all on table public.loan_repayments from public, anon, authenticated;
revoke all on table public.other_transactions from public, anon, authenticated;
revoke all on table public.cutover_batches from public, anon, authenticated;
revoke all on table public.cutover_lines from public, anon, authenticated;

grant select on table public.contributions to authenticated;
grant select on table public.contribution_allocations to authenticated;
grant select on table public.awards to authenticated;
grant select on table public.award_positions to authenticated;
grant select on table public.award_beneficiaries to authenticated;
grant select on table public.payouts to authenticated;
grant select on table public.borrowers to authenticated;
grant select on table public.loans to authenticated;
grant select on table public.loan_repayments to authenticated;
grant select on table public.other_transactions to authenticated;
grant select on table public.cutover_batches to authenticated;
grant select on table public.cutover_lines to authenticated;
grant select on public.activated_cutover_summary to authenticated;

revoke all on function app_private.validate_business_date(uuid, date, boolean, date)
  from public, anon, authenticated;
revoke all on function app_private.post_ledger_entry(
  uuid,
  uuid,
  public.ledger_kind,
  public.money_direction,
  bigint,
  date,
  text,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  uuid,
  date,
  uuid
) from public, anon, authenticated;

revoke all on function app_private.allow_cutover_mutation() from public, anon, authenticated;
revoke all on function app_private.allow_cash_check_bypass() from public, anon, authenticated;
revoke all on function app_private.largest_remainder_split(bigint, jsonb) from public, anon, authenticated;
revoke all on function app_private.allocate_contribution(uuid, uuid, uuid, bigint, uuid, boolean) from public, anon, authenticated;
revoke all on function app_private.cutover_batch_payload(uuid) from public, anon, authenticated;
revoke all on function app_private.cutover_input_hash(uuid) from public, anon, authenticated;
revoke all on function app_private.cutover_execute(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function app_private.snapshot_outstanding_pkr(uuid) from public, anon, authenticated;

revoke all on function public.rpc_create_cutover_draft(uuid, date, bigint, uuid) from public, anon;
revoke all on function public.rpc_upsert_cutover_line(uuid, uuid, uuid, public.cutover_line_kind, bigint, date, uuid, text, jsonb, integer, uuid) from public, anon;
revoke all on function public.rpc_delete_cutover_line(uuid, uuid, uuid, integer, uuid) from public, anon;
revoke all on function public.rpc_validate_cutover(uuid, uuid, integer, uuid) from public, anon;
revoke all on function public.rpc_activate_cutover(uuid, uuid, text, integer, uuid) from public, anon;

grant execute on function public.rpc_create_cutover_draft(uuid, date, bigint, uuid) to authenticated;
grant execute on function public.rpc_upsert_cutover_line(uuid, uuid, uuid, public.cutover_line_kind, bigint, date, uuid, text, jsonb, integer, uuid) to authenticated;
grant execute on function public.rpc_delete_cutover_line(uuid, uuid, uuid, integer, uuid) to authenticated;
grant execute on function public.rpc_validate_cutover(uuid, uuid, integer, uuid) to authenticated;
grant execute on function public.rpc_activate_cutover(uuid, uuid, text, integer, uuid) to authenticated;

commit;
