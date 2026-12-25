-- 032: SQL Editor as postgres, after the preceding APPLY.
-- Both outcomes intentionally raise an exception, rolling back migration and fixtures.
-- Success is exactly "032 PASSED / ПРОШЛО: 7/7". Any other error is a failure.
begin;
-- Public client links never expose internal review notes or codes.
create or replace function public.client_project_view(p_token text default null,p_project_id uuid default null,p_owner_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_project_id uuid; v_company_id uuid; v_owner_email text; v_link public.client_links%rowtype; v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if p_owner_id is not null then
    select p.id,p.company_id,u.email into v_project_id,v_company_id,v_owner_email from public.projects p
      join public.profiles owner_profile on owner_profile.company_id=p.company_id and owner_profile.id=p_owner_id and owner_profile.role='gc'
      join auth.users u on u.id=owner_profile.id where p.id=p_project_id;
    if v_project_id is null or v_owner_email is null then raise exception 'forbidden'; end if;
    perform public.assert_company_email(v_company_id,v_owner_email);
  else
    update public.client_links cl set last_used_at=now()
      where cl.token_hash=encode(digest(p_token,'sha256'),'hex') and cl.revoked_at is null and cl.expires_at>now()
      returning cl.* into v_link;
    if not found then raise exception 'invalid_client_link'; end if;
    v_project_id:=v_link.project_id;
  end if;
  select jsonb_build_object('project_id',p.id,'project_name',p.name,
    'disclaimer','client.disclaimer.percentNotPayment',
    'overall_confirmed_percent',(select round(sum(ps.weight::numeric*latest.confirmed_percent)/nullif(sum(ps.weight),0))::integer
      from public.project_stages ps
      join public.project_stage_client_visibility vis on vis.project_stage_id=ps.id and vis.project_id=p.id and vis.visible
      join lateral (select r.confirmed_percent from public.stage_reports r
        where r.project_stage_id=ps.id and r.project_id=p.id and r.status='confirmed'
        order by r.created_at desc,r.id desc limit 1) latest on true),
    'last_confirmed_at',(select max(sr.created_at) from public.stage_reports sr
      join public.project_stage_client_visibility vis on vis.project_stage_id=sr.project_stage_id and vis.project_id=p.id and vis.visible
      where sr.project_id=p.id and sr.status='confirmed'),
    'stages',coalesce((select jsonb_agg(jsonb_build_object(
      'stage_id',ps.id,'name',coalesce(ps.custom_name,st.name),'confirmed_percent',sr.confirmed_percent,'updated_at',sr.created_at,
      'photos',case when visibility.photos_visible then coalesce((
        select jsonb_agg(jsonb_build_object('path',ph.storage_path,'taken_at',sr.taken_at)) from public.photos ph
        where ph.report_id=sr.id and ph.project_id=p.id
          and split_part(ph.storage_path,'/',1)=p.id::text and ph.storage_path !~ '(^|/)\.\.(/|$)'
      ),'[]'::jsonb) else '[]'::jsonb end
    ) order by coalesce(st.sort_order,ps.custom_sort_order),ps.id)
    from public.project_stages ps left join public.stage_templates st on st.id=ps.stage_template_id
    join public.project_stage_client_visibility visibility on visibility.project_id=p.id
      and visibility.project_stage_id=ps.id and visibility.visible
    join lateral (select report.confirmed_percent,report.created_at,report.taken_at,report.id from public.stage_reports report
      where report.project_stage_id=ps.id and report.project_id=p.id and report.status='confirmed'
      order by report.created_at desc,report.id desc limit 1) sr on true),'[]'::jsonb)
  ) into v_result from public.projects p where p.id=v_project_id;
  return v_result;
end $$;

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
insert into pg_temp._r4_tap(line) select plan(7);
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

update public.stage_reports set review_note='internal-decision' where id='ec000000-0000-4000-8000-000000000019';
update public.project_stages set custom_name='Custom visible stage' where id='ec000000-0000-4000-8000-000000000012';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into pg_temp._r4_tap(line) select ok(not ((public.client_project_view('qa-client')->'stages'->0) ? 'review_code'),'token view omits review_code entirely');
insert into pg_temp._r4_tap(line) select ok(not ((public.client_project_view(null,'ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000003')->'stages'->0) ? 'review_code'),'owner preview also omits review_code');
insert into pg_temp._r4_tap(line) select ok(public.client_project_view('qa-client')::text not like '%internal-decision%','internal review text never reaches JSON');
insert into pg_temp._r4_tap(line) select is(public.client_project_view('qa-client')->'stages'->0->>'name','Custom visible stage','custom stage names preserved');
insert into pg_temp._r4_tap(line) select is(public.client_project_view('qa-client')->>'overall_confirmed_percent','60','verified percentage unchanged');
insert into pg_temp._r4_tap(line) select is(jsonb_array_length(public.client_project_view('qa-client')->'stages'->0->'photos'),1,'permitted photos preserved');
insert into pg_temp._r4_tap(line) select is(jsonb_array_length(public.client_project_view('qa-client')->'stages'),1,'hidden stages remain hidden');
reset role;
insert into pg_temp._r4_tap(line) select * from finish();

$test_body$;
    select array_agg(line order by seq) into v_lines from pg_temp._r4_tap;
    raise exception using errcode='Z0032',message='rollback test fixtures';
  exception when others then
    if sqlstate<>'Z0032' then v_runtime:=sqlstate||': '||sqlerrm; end if;
  end;
  if v_runtime is not null then raise exception '032 FAILED / УПАЛО: %. Ничего не сохранено.',v_runtime; end if;
  foreach v_line in array coalesce(v_lines,array[]::text[]) loop
    if v_line='1..7' then v_plans:=v_plans+1;
    elsif v_line ~ '^ok [0-9]+' then v_ok:=v_ok+1;
    else
      if v_line ~ '^not ok' then v_bad:=v_bad+1; end if;
      v_detail:=v_detail||E'\n'||v_line;
    end if;
  end loop;
  if v_plans=1 and v_bad=0 and v_ok=7 and v_detail='' then
    raise exception '032 PASSED / ПРОШЛО: %/7. Ничего не сохранено; APPLY запускается отдельно.',v_ok;
  else
    raise exception '032 FAILED / УПАЛО: % passed, % failed, % plans. Ничего не сохранено.%',v_ok,v_bad,v_plans,left(v_detail,10000);
  end if;
end $editor$;
rollback;
