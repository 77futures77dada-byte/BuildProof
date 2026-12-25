-- 035: SQL Editor as postgres, after the preceding APPLY.
-- Both outcomes intentionally raise an exception, rolling back migration and fixtures.
-- Success is exactly "035 PASSED / ПРОШЛО: 6/6". Any other error is a failure.
begin;
-- Storage trusts a client-supplied Content-Type. Only the server can decode bytes.
-- Deploy /api/photo-upload and the updated upload transports before applying this file.
drop policy if exists project_photos_insert on storage.objects;
drop policy if exists project_photos_validated_insert on storage.objects;
create policy project_photos_validated_insert on storage.objects as restrictive
  for insert to anon,authenticated with check (bucket_id<>'project-photos');
drop policy if exists project_photos_validated_update on storage.objects;
create policy project_photos_validated_update on storage.objects as restrictive
  for update to anon,authenticated using (bucket_id<>'project-photos') with check (bucket_id<>'project-photos');
-- service_role bypasses RLS; existing billing and quota triggers still run.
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
insert into pg_temp._r4_tap(line) select plan(6);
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

insert into storage.objects(bucket_id,name,metadata) values ('project-photos','ec000000-0000-4000-8000-000000000010/ec000000-0000-4000-8000-000000000012/existing.jpg','{"size":12,"mimetype":"image/jpeg"}');
-- Restrictive policies must still work if another permissive policy is introduced.
create policy qa035_permissive_insert on storage.objects for insert to authenticated with check (true);
create policy qa035_permissive_update on storage.objects for update to authenticated using (true) with check (true);
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
insert into pg_temp._r4_tap(line) select throws_ok($$insert into storage.objects(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010/ec000000-0000-4000-8000-000000000012/spoof.jpg','{"mimetype":"image/jpeg","size":20}')$$,'42501',null,'owner cannot bypass server validation with a MIME header');
insert into pg_temp._r4_tap(line) select is((select count(*) from storage.objects where name like '%/existing.jpg'),1::bigint,'authorized reads still work');
update storage.objects set metadata='{"mimetype":"text/html"}' where name like '%/existing.jpg';
insert into pg_temp._r4_tap(line) select is((select metadata->>'mimetype' from storage.objects where name like '%/existing.jpg'),'image/jpeg','direct UPDATE cannot replace validated objects');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000005","email":"worker@qa-r1.test"}',true);
insert into pg_temp._r4_tap(line) select throws_ok($$insert into storage.objects(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010/ec000000-0000-4000-8000-000000000012/worker.jpg','{"mimetype":"image/jpeg","size":20}')$$,'42501',null,'worker also uses validated upload endpoint');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into pg_temp._r4_tap(line) select lives_ok($$insert into storage.objects(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010/ec000000-0000-4000-8000-000000000012/server.jpg','{"mimetype":"image/jpeg","size":20}')$$,'trusted validated server uploads remain allowed');
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
insert into pg_temp._r4_tap(line) select throws_ok($$insert into storage.objects(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010/ec000000-0000-4000-8000-000000000012/anon.jpg','{"mimetype":"image/jpeg","size":20}')$$,'42501',null,'anonymous direct upload denied');
reset role;
insert into pg_temp._r4_tap(line) select * from finish();

$test_body$;
    select array_agg(line order by seq) into v_lines from pg_temp._r4_tap;
    raise exception using errcode='Z0032',message='rollback test fixtures';
  exception when others then
    if sqlstate<>'Z0032' then v_runtime:=sqlstate||': '||sqlerrm; end if;
  end;
  if v_runtime is not null then raise exception '035 FAILED / УПАЛО: %. Ничего не сохранено.',v_runtime; end if;
  foreach v_line in array coalesce(v_lines,array[]::text[]) loop
    if v_line='1..6' then v_plans:=v_plans+1;
    elsif v_line ~ '^ok [0-9]+' then v_ok:=v_ok+1;
    else
      if v_line ~ '^not ok' then v_bad:=v_bad+1; end if;
      v_detail:=v_detail||E'\n'||v_line;
    end if;
  end loop;
  if v_plans=1 and v_bad=0 and v_ok=6 and v_detail='' then
    raise exception '035 PASSED / ПРОШЛО: %/6. Ничего не сохранено; APPLY запускается отдельно.',v_ok;
  else
    raise exception '035 FAILED / УПАЛО: % passed, % failed, % plans. Ничего не сохранено.%',v_ok,v_bad,v_plans,left(v_detail,10000);
  end if;
end $editor$;
rollback;
