-- 034: SQL Editor as postgres, after the preceding APPLY.
-- Both outcomes intentionally raise an exception, rolling back migration and fixtures.
-- Success is exactly "034 PASSED / ПРОШЛО: 13/13". Any other error is a failure.
begin;
-- Definition only: applying this migration never reseeds a company or rotates a link.
create or replace function public.prepare_demo_reseed(p_company_id uuid)
returns uuid[] language plpgsql security definer set search_path=public as $$
declare v_visible uuid[]; v_projects uuid[];
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.company_id=p_company_id and p.role='gc' and
      (p_company_id,u.email) in (
        ('a1500000-0000-4000-8000-000000000001'::uuid,'demo-ru@demo.buildproof.test'),
        ('a1500000-0000-4000-8000-000000000002'::uuid,'demo-et@demo.buildproof.test'),
        ('a1500000-0000-4000-8000-000000000003'::uuid,'demo-en@demo.buildproof.test')
      )
  ) then raise exception 'not_demo_company'; end if;
  perform pg_advisory_xact_lock(hashtextextended('demo-reseed:'||p_company_id::text,0));
  select coalesce(array_agg(id),'{}'::uuid[]) into v_projects from public.projects where company_id=p_company_id;
  select coalesce(array_agg(project_stage_id),'{}'::uuid[]) into v_visible
    from public.project_stage_client_visibility where project_id=any(v_projects) and visible;
  -- Keep the published stages, their history and photo references byte-for-byte.
  -- Removing a link only clears its nullable FK on retained reports.
  delete from public.stage_history where project_stage_id in
    (select id from public.project_stages where project_id=any(v_projects) and not id=any(v_visible));
  delete from public.photos where project_id=any(v_projects)
    and (project_stage_id is null or not project_stage_id=any(v_visible));
  delete from public.worker_report_upload_reservations where worker_link_id in
    (select id from public.worker_links where project_id=any(v_projects));
  delete from public.stage_reports where project_id=any(v_projects) and not project_stage_id=any(v_visible);
  delete from public.worker_links where project_id=any(v_projects);
  delete from public.client_links where project_id=any(v_projects);
  return v_visible;
end $$;
revoke all on function public.prepare_demo_reseed(uuid) from public,anon,authenticated;
grant execute on function public.prepare_demo_reseed(uuid) to service_role;
notify pgrst,'reload schema';

do $editor$
declare v_lines text[]; v_line text; v_ok int:=0; v_bad int:=0; v_plans int:=0; v_detail text:=''; v_runtime text;
begin
  begin
    create temp table _r4_tap(seq bigint generated always as identity,line text not null) on commit drop;
    grant insert on pg_temp._r4_tap to authenticated,anon,service_role;
    grant usage on sequence pg_temp._r4_tap_seq_seq to authenticated,anon,service_role;
    execute $test_body$
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
insert into pg_temp._r4_tap(line) select plan(13);
insert into public.companies(id,name,trial_ends_at) values
 ('a1500000-0000-4000-8000-000000000003','Demo EN',public.trial_end_tallinn(now())) on conflict (id) do nothing;
-- Existing demo firms may be expired or paused. These fixture changes all roll back.
update public.companies set payment_status='active' where id='a1500000-0000-4000-8000-000000000003';
update public.projects set status='active' where company_id='a1500000-0000-4000-8000-000000000003' and status='paused';
insert into auth.users(id,email,encrypted_password) values
 ('e3400000-0000-4000-8000-000000000001',
  case when exists(select 1 from auth.users where lower(email)='demo-en@demo.buildproof.test')
    then 'qa034-fixture@demo.buildproof.test' else 'demo-en@demo.buildproof.test' end,'unchanged-sentinel');
insert into public.profiles(id,company_id,role,full_name) values
 ('e3400000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000003','gc','QA demo owner');
insert into public.projects(id,company_id,name) values
 ('e3400000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000003','Demo project');
insert into public.project_stages(id,project_id,custom_name,progress_percent) values
 ('e3400000-0000-4000-8000-000000000003','e3400000-0000-4000-8000-000000000002','Published',60),
 ('e3400000-0000-4000-8000-000000000004','e3400000-0000-4000-8000-000000000002','Hidden',40);
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible) values
 ('e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000003',true,true);
insert into public.worker_links(id,project_id,created_by,display_name,token_hash,expires_at,revoked_at) values
 ('e3400000-0000-4000-8000-000000000005','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000001','QA r3 revoked',repeat('a',64),now()+interval '1 day',now()),
 ('e3400000-0000-4000-8000-000000000006','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000001','Active',repeat('b',64),now()+interval '1 day',null);
insert into public.client_links(project_id,created_by,display_name,token_hash,expires_at,revoked_at) values
 ('e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000001','QA r3 revoked',repeat('c',64),now()+interval '1 day',now());
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,status,confirmed_percent) values
 ('e3400000-0000-4000-8000-000000000007','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000003','e3400000-0000-4000-8000-000000000006',0,60,'confirmed',60),
 ('e3400000-0000-4000-8000-000000000008','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000004','e3400000-0000-4000-8000-000000000006',0,40,'confirmed',40);
insert into public.photos(project_id,project_stage_id,report_id,storage_path) values
 ('e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000003','e3400000-0000-4000-8000-000000000007','e3400000-0000-4000-8000-000000000002/real.jpg');
insert into storage.objects(bucket_id,name,metadata) values
 ('project-photos','e3400000-0000-4000-8000-000000000002/real.jpg','{"size":12,"mimetype":"image/jpeg"}');
create temp table qa034_visible_before on commit drop as
  select array_agg(v.project_stage_id order by v.project_stage_id) ids
  from public.project_stage_client_visibility v join public.projects p on p.id=v.project_id
  where p.company_id='a1500000-0000-4000-8000-000000000003' and v.visible;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into pg_temp._r4_tap(line) select throws_ok($$select public.prepare_demo_reseed('e3400000-0000-4000-8000-000000000099')$$,'P0001','not_demo_company','real firms cannot be reseeded');
insert into pg_temp._r4_tap(line) select is(array(select unnest(public.prepare_demo_reseed('a1500000-0000-4000-8000-000000000003')) order by 1),
  (select ids from pg_temp.qa034_visible_before),'all existing and fixture published stage IDs returned');
insert into pg_temp._r4_tap(line) select is((select count(*) from public.worker_links where project_id='e3400000-0000-4000-8000-000000000002'),0::bigint,'all active and revoked worker links removed');
insert into pg_temp._r4_tap(line) select is((select count(*) from public.client_links where project_id='e3400000-0000-4000-8000-000000000002'),0::bigint,'revoked client links removed');
insert into pg_temp._r4_tap(line) select is((select count(*) from public.stage_reports where id='e3400000-0000-4000-8000-000000000007'),1::bigint,'published report retained');
insert into pg_temp._r4_tap(line) select is((select count(*) from public.stage_reports where id='e3400000-0000-4000-8000-000000000008'),0::bigint,'hidden generated report cleared');
insert into pg_temp._r4_tap(line) select is((select count(*) from public.photos where report_id='e3400000-0000-4000-8000-000000000007'),1::bigint,'published photo reference retained');
insert into pg_temp._r4_tap(line) select is((select count(*) from storage.objects where name='e3400000-0000-4000-8000-000000000002/real.jpg'),1::bigint,'Storage object untouched');
insert into pg_temp._r4_tap(line) select is((select progress_percent from public.project_stages where id='e3400000-0000-4000-8000-000000000003'),60,'published percentage retained');
insert into pg_temp._r4_tap(line) select ok((select visible and photos_visible from public.project_stage_client_visibility where project_stage_id='e3400000-0000-4000-8000-000000000003'),'visibility settings preserved');
insert into pg_temp._r4_tap(line) select is((select encrypted_password from auth.users where id='e3400000-0000-4000-8000-000000000001'),'unchanged-sentinel','existing password unchanged');
insert into pg_temp._r4_tap(line) select lives_ok($$select public.prepare_demo_reseed('a1500000-0000-4000-8000-000000000003')$$,'reseed preparation is repeatable');
insert into pg_temp._r4_tap(line) select ok(not has_function_privilege('authenticated','public.prepare_demo_reseed(uuid)','EXECUTE'),'tenant accounts cannot call reseed helper');
insert into pg_temp._r4_tap(line) select * from finish();

$test_body$;
    select array_agg(line order by seq) into v_lines from pg_temp._r4_tap;
    raise exception using errcode='Z0032',message='rollback test fixtures';
  exception when others then
    if sqlstate<>'Z0032' then v_runtime:=sqlstate||': '||sqlerrm; end if;
  end;
  if v_runtime is not null then raise exception '034 FAILED / УПАЛО: %. Ничего не сохранено.',v_runtime; end if;
  foreach v_line in array coalesce(v_lines,array[]::text[]) loop
    if v_line='1..13' then v_plans:=v_plans+1;
    elsif v_line ~ '^ok [0-9]+' then v_ok:=v_ok+1;
    else
      if v_line ~ '^not ok' then v_bad:=v_bad+1; end if;
      v_detail:=v_detail||E'\n'||v_line;
    end if;
  end loop;
  if v_plans=1 and v_bad=0 and v_ok=13 and v_detail='' then
    raise exception '034 PASSED / ПРОШЛО: %/13. Ничего не сохранено; APPLY запускается отдельно.',v_ok;
  else
    raise exception '034 FAILED / УПАЛО: % passed, % failed, % plans. Ничего не сохранено.%',v_ok,v_bad,v_plans,left(v_detail,10000);
  end if;
end $editor$;
rollback;
