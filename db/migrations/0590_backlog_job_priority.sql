-- Operator-started imports, exports and transfers queue at priority 10, the renewals' priority, so
-- they take turns with renewals in queue order (backlog work is 20; numbering 5); graphile-worker
-- runs the lowest number first. Bodies unchanged but for `priority`. See OPERATOR_JOB_PRIORITY in
-- src/platform/job-priority.ts.
create or replace function public.app_queue_transfer_run(p_run uuid, p_trace text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.transfer_configurations t
     where t.id = p_run
       and t.run_kind = 'async'
       and t.status = 'queued'
       and t.organization_id = nullif(current_setting('app.org_id', true), '')::uuid
  ) then
    raise exception 'app_queue_transfer_run: no queued transfer % in this organization', p_run;
  end if;
  perform graphile_worker.add_job(
    'transfer_run',
    json_strip_nulls(json_build_object(
      'run', p_run::text,
      '_trace', case when p_trace is null then null else json_build_object('traceId', p_trace) end
    )),
    max_attempts => 5,
    job_key => 'transfer_run:' || p_run::text,
    priority => 10
  );
end
$$;
--> statement-breakpoint
create or replace function public.app_queue_import_job(p_task text, p_run uuid, p_trace text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if p_task not in ('import_check', 'import_run', 'import_undo') then
    raise exception 'app_queue_import_job: unknown task %', p_task;
  end if;
  v_status := case p_task when 'import_check' then 'checking' when 'import_run' then 'queued' else 'undoing' end;
  if not exists (
    select 1 from public.import_runs r
     where r.id = p_run
       and r.status = v_status
       and r.organization_id = nullif(current_setting('app.org_id', true), '')::uuid
  ) then
    raise exception 'app_queue_import_job: no % import % in this organization', v_status, p_run;
  end if;
  perform graphile_worker.add_job(
    p_task,
    json_strip_nulls(json_build_object(
      'run', p_run::text,
      '_trace', case when p_trace is null then null else json_build_object('traceId', p_trace) end
    )),
    max_attempts => 5,
    job_key => p_task || ':' || p_run::text,
    priority => 10
  );
end
$$;
--> statement-breakpoint
create or replace function public.app_queue_export_job(p_run uuid, p_trace text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.export_runs r
     where r.id = p_run
       and r.status = 'queued'
       and r.organization_id = nullif(current_setting('app.org_id', true), '')::uuid
  ) then
    raise exception 'app_queue_export_job: no queued export % in this organization', p_run;
  end if;
  perform graphile_worker.add_job(
    'export_run',
    json_strip_nulls(json_build_object(
      'run', p_run::text,
      '_trace', case when p_trace is null then null else json_build_object('traceId', p_trace) end
    )),
    max_attempts => 5,
    job_key => 'export_run:' || p_run::text,
    priority => 10
  );
end
$$;
