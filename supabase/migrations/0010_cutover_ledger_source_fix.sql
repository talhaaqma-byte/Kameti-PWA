begin;

-- Ledger entries must reference exactly one domain source; cutover batch linkage
-- lives on domain rows (contributions, payouts, loans), not ledger_entries.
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

commit;
