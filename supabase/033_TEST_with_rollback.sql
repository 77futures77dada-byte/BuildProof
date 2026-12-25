-- 033: SQL Editor as postgres, after the preceding APPLY.
-- Both outcomes intentionally raise an exception, rolling back migration and fixtures.
-- Success is exactly "033 PASSED / ПРОШЛО: 8/8". Any other error is a failure.
begin;
-- Keep the role boundary explicit even if project access changes later.
drop policy if exists issues_insert on public.issues;
create policy issues_insert on public.issues for insert to authenticated with check (
  created_by=auth.uid()
  and public.current_user_role() in ('gc','foreman','worker')
  and public.has_project_access(project_id)
  and public.current_company_can_write()
);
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
insert into pg_temp._r4_tap(line) select plan(8);
insert into public.companies(id,name,payment_status,trial_ends_at) values
 ('ec000000-0000-4000-8000-000000000001','QA A','active',now()+interval '10 days'),('ec000000-0000-4000-8000-000000000002','QA B','active',now()+interval '10 days');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('ec000000-0000-4000-8000-000000000003','owner@qa-r1.test',now(),'{}','{}'),('ec000000-0000-4000-8000-000000000004','foreman@qa-r1.test',now(),'{}','{}'),
 ('ec000000-0000-4000-8000-000000000005','worker@qa-r1.test',now(),'{}','{}'),('ec000000-0000-4000-8000-000000000006','owner@other-r1.test',now(),'{}','{}'),
 ('ec000000-0000-4000-8000-000000000008','unverified@qa-r1.test',null,'{}','{}'),('ec000000-0000-4000-8000-000000000009','new@qa-r1.test',now(),'{}','{}');
insert into public.profiles(id,company_id,role,full_name) values
 ('ec000000-0000-4000-8000-000000000003','ec000000-0000-4000-8000-000000000001','gc','Owner'),('ec000000-0000-4000-8000-000000000004','ec000000-0000-4000-8000-000000000001','foreman','Foreman'),('ec000000-0000-4000-8000-000000000005','ec000000-0000-4000-8000-000000000001','worker','Worker'),('ec000000-0000-4000-8000-000000000006','ec000000-0000-4000-8000-000000000002','gc','Other');
insert into public.projects(id,company_id,name,budget) values ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000001','Project A',1234),('ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000002','Project B',9999);
insert into public.project_access(project_id,user_id) values ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000004'),('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000005');
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000010',id,80 from public.stage_templates order by sort_order limit 1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000013','ec000000-0000-4000-8000-000000000010',id,99 from public.stage_templates order by sort_order offset 1 limit 1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000014','ec000000-0000-4000-8000-000000000011',id,0 from public.stage_templates order by sort_order limit 1;
insert into public.worker_links(id,project_id,created_by,display_name,token_hash,expires_at) values
 ('ec000000-0000-4000-8000-000000000015','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000003','Mart',encode(digest('qa-worker','sha256'),'hex'),now()+interval '10 days'),
 ('ec000000-0000-4000-8000-000000000016','ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000006','Other worker',encode(digest('qa-other','sha256'),'hex'),now()+interval '10 days');
insert into public.client_links(id,project_id,created_by,display_name,token_hash,expires_at)
 values('ec000000-0000-4000-8000-000000000017','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000003','Client link',encode(digest('qa-client','sha256'),'hex'),now()+interval '10 days');
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible) values
 ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012',true,true),('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000013',false,false);
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,claimed_percent,
 previous_confirmed_percent,confirmed_percent,status,created_at,reviewed_at,taken_at) values
 ('ec000000-0000-4000-8000-000000000018','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',0,40,40,0,40,'confirmed',now()-interval '4 days',now(),now()-interval '4 days'),
 ('ec000000-0000-4000-8000-000000000019','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',40,60,60,40,60,'confirmed',now()-interval '2 days',now()-interval '2 days',now()-interval '2 days'),
 ('ec000000-0000-4000-8000-000000000020','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',60,80,80,60,80,'accepted',now(),null,now()),
 ('ec000000-0000-4000-8000-000000000021','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',80,20,20,60,60,'pending',now(),null,now()),
 ('ec000000-0000-4000-8000-000000000022','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000013','ec000000-0000-4000-8000-000000000015',0,99,99,0,99,'confirmed',now(),now(),now());
insert into public.photos(id,project_id,project_stage_id,storage_path,report_id)
 values('ec000000-0000-4000-8000-000000000023','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000010'::text||'/qa.jpg','ec000000-0000-4000-8000-000000000019');
insert into public.tasks(project_id,title) values('ec000000-0000-4000-8000-000000000010','Internal task');
insert into public.issues(project_id,title) values('ec000000-0000-4000-8000-000000000010','Internal issue');

alter table public.profiles disable trigger profiles_reject_client_role;
insert into public.profiles(id,company_id,role,full_name) values('ec000000-0000-4000-8000-000000000009','ec000000-0000-4000-8000-000000000001','client','Legacy client');
alter table public.profiles enable trigger profiles_reject_client_role;
insert into public.project_access(project_id,user_id) values('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000009');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","email":"owner@qa-r1.test","sub":"ec000000-0000-4000-8000-000000000003"}',true);
insert into pg_temp._r4_tap(line) select lives_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000010','Owner issue',auth.uid())$$,'owner can create own-project issues');
select set_config('request.jwt.claims','{"role":"authenticated","email":"owner@qa-r1.test","sub":"ec000000-0000-4000-8000-000000000004"}',true);
insert into pg_temp._r4_tap(line) select lives_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000010','Foreman issue',auth.uid())$$,'assigned foreman can create issues');
select set_config('request.jwt.claims','{"role":"authenticated","email":"owner@qa-r1.test","sub":"ec000000-0000-4000-8000-000000000005"}',true);
insert into pg_temp._r4_tap(line) select lives_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000010','Worker issue',auth.uid())$$,'assigned worker can create issues');
insert into pg_temp._r4_tap(line) select throws_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000011','Foreign',auth.uid())$$,'42501',null,'worker cannot write another company');
insert into pg_temp._r4_tap(line) select throws_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000010','Forged','ec000000-0000-4000-8000-000000000003')$$,'42501',null,'author identity cannot be forged');
select set_config('request.jwt.claims','{"role":"authenticated","email":"owner@qa-r1.test","sub":"ec000000-0000-4000-8000-000000000009"}',true);
insert into pg_temp._r4_tap(line) select throws_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000010','Legacy client',auth.uid())$$,'42501',null,'legacy client is denied');
reset role;
-- Isolate the explicit policy boundary from the access helper. Transaction rolls this stub back.
create or replace function public.has_project_access(p_project_id uuid) returns boolean language sql stable security definer as $$select true$$;
create or replace function public.current_company_can_write() returns boolean language sql stable security definer as $$select true$$;
set local role authenticated;
insert into pg_temp._r4_tap(line) select throws_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000010','Legacy client',auth.uid())$$,'42501',null,'role policy still denies client when access helper grants access');
reset role;
update public.companies set payment_status='canceled',trial_ends_at=now()-interval '1 day' where id='ec000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","email":"owner@qa-r1.test","sub":"ec000000-0000-4000-8000-000000000003"}',true);
insert into pg_temp._r4_tap(line) select throws_ok($$insert into public.issues(project_id,title,created_by) values('ec000000-0000-4000-8000-000000000010','Expired company',auth.uid())$$,'P0001','company_read_only','role allowlist does not bypass billing guard');
reset role;
insert into pg_temp._r4_tap(line) select * from finish();

$test_body$;
    select array_agg(line order by seq) into v_lines from pg_temp._r4_tap;
    raise exception using errcode='Z0032',message='rollback test fixtures';
  exception when others then
    if sqlstate<>'Z0032' then v_runtime:=sqlstate||': '||sqlerrm; end if;
  end;
  if v_runtime is not null then raise exception '033 FAILED / УПАЛО: %. Ничего не сохранено.',v_runtime; end if;
  foreach v_line in array coalesce(v_lines,array[]::text[]) loop
    if v_line='1..8' then v_plans:=v_plans+1;
    elsif v_line ~ '^ok [0-9]+' then v_ok:=v_ok+1;
    else
      if v_line ~ '^not ok' then v_bad:=v_bad+1; end if;
      v_detail:=v_detail||E'\n'||v_line;
    end if;
  end loop;
  if v_plans=1 and v_bad=0 and v_ok=8 and v_detail='' then
    raise exception '033 PASSED / ПРОШЛО: %/8. Ничего не сохранено; APPLY запускается отдельно.',v_ok;
  else
    raise exception '033 FAILED / УПАЛО: % passed, % failed, % plans. Ничего не сохранено.%',v_ok,v_bad,v_plans,left(v_detail,10000);
  end if;
end $editor$;
rollback;
