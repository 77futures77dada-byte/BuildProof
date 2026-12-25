-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C6: explicit decreases apply; stale reports without a reason cannot roll a stage back.
create or replace function public.review_stage_report(p_report_id uuid,p_confirm boolean,p_note text default null)
returns text language plpgsql security definer set search_path=public as $$
declare
  v_uid uuid:=auth.uid(); v_role public.user_role; v_report public.stage_reports%rowtype;
  v_stage_percent integer; v_project_status public.project_status;
begin
  select role into v_role from public.profiles where id=v_uid;
  if v_uid is null or v_role is null or v_role not in ('foreman','gc') then raise exception 'forbidden'; end if;
  select * into v_report from public.stage_reports where id=p_report_id for update;
  if not found or v_report.project_id not in
    (select p.id from public.projects p where p.company_id=public.current_user_company_id()) then
    raise exception 'report_not_found';
  end if;
  if v_role='foreman' and not public.has_project_access(v_report.project_id) then raise exception 'report_not_found'; end if;
  if v_report.reporter_id=v_uid then raise exception 'self_review_forbidden'; end if;
  if v_report.status<>'pending' then raise exception 'report_not_reviewable'; end if;
  select ps.progress_percent,p.status into v_stage_percent,v_project_status
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=v_report.project_stage_id for update of ps;
  if not found then raise exception 'stage_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if not public.company_can_write((select company_id from public.projects where id=v_report.project_id)) then raise exception 'company_read_only'; end if;
  if v_project_status='paused' then raise exception 'project_paused'; end if;
  if p_confirm then
    if v_report.new_percent<v_stage_percent and v_report.decrease_reason is null then
      update public.stage_reports set status='confirmed',confirmed_percent=v_stage_percent,
        reviewed_by=v_uid,reviewed_at=now(),review_note='confirmed_without_stage_rollback'
        where id=p_report_id;
    else
      update public.stage_reports set status='confirmed',confirmed_percent=v_report.new_percent,
        reviewed_by=v_uid,reviewed_at=now(),review_note=null where id=p_report_id;
      if v_report.new_percent is distinct from v_stage_percent then
        update public.project_stages set progress_percent=v_report.new_percent,updated_at=now(),updated_by=v_uid
          where id=v_report.project_stage_id;
        insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,report_id,reason)
          select v_report.project_stage_id,v_stage_percent,v_report.new_percent,v_uid,v_report.id,v_report.decrease_reason
          where not exists(select 1 from public.stage_history where report_id=v_report.id);
      end if;
    end if;
    return 'confirmed';
  end if;
  update public.stage_reports set status='rejected',reviewed_by=v_uid,reviewed_at=now(),review_note=nullif(btrim(p_note),'')
    where id=p_report_id;
  return 'rejected';
end $$;

notify pgrst,'reload schema';

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(6);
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

update public.stage_reports set decrease_reason='demolition' where id='ec000000-0000-4000-8000-000000000021';
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
select is(public.review_stage_report('ec000000-0000-4000-8000-000000000021',true),'confirmed','explicit decrease confirmed');
select is((select progress_percent from public.project_stages where id='ec000000-0000-4000-8000-000000000012'),20,'explicit decrease moves stage');
select is((select reason from public.stage_history where report_id='ec000000-0000-4000-8000-000000000021'),'demolition','history records reason');
reset role;
select set_config('request.jwt.claims','{}',true);
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,status)
 values('ee000000-0000-4000-8000-000000000002','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',0,10,'pending');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
select is(public.review_stage_report('ee000000-0000-4000-8000-000000000002',true),'confirmed','stale report still confirmable');
select is((select progress_percent from public.project_stages where id='ec000000-0000-4000-8000-000000000012'),20,'stale report without reason does not roll back');
select is((select review_note from public.stage_reports where id='ee000000-0000-4000-8000-000000000002'),'confirmed_without_stage_rollback','no-change code persists');

reset role;
select * from finish();

rollback;
