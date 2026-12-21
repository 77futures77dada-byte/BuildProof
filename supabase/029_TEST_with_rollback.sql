-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C13: allow authorized orphan/reservation cleanup without reopening business writes.
create or replace function public.guard_project_photo_storage()
returns trigger language plpgsql security definer set search_path=public,storage as $$
declare v_name text; v_bucket text; v_project_id uuid; v_company_id uuid; v_status text; v_size bigint;
begin
  if tg_op='DELETE' then v_name:=old.name; v_bucket:=old.bucket_id;
  else v_name:=new.name; v_bucket:=new.bucket_id; end if;
  if v_bucket<>'project-photos' then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  if coalesce((storage.foldername(v_name))[1],'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if tg_op='DELETE' then return old; end if;
    raise exception 'invalid_photo_path';
  end if;
  v_project_id:=((storage.foldername(v_name))[1])::uuid;
  select p.company_id,p.status into v_company_id,v_status from public.projects p where p.id=v_project_id;
  if v_company_id is null then
    if tg_op='DELETE' then return old; end if;
    raise exception 'project_not_found';
  end if;
  perform 1 from public.companies c where c.id=v_company_id for update;
  if tg_op='DELETE' then return old; end if;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  if tg_op='DELETE' then return old; end if;
  if v_status='paused' then raise exception 'project_paused'; end if;
  v_size:=case when coalesce(new.metadata->>'size','') ~ '^[0-9]+$' then (new.metadata->>'size')::bigint else 0 end;
  if (v_size>0 and public.company_storage_used(v_company_id)
       - (case when tg_op='UPDATE' and old.bucket_id='project-photos' and coalesce(old.metadata->>'size','') ~ '^[0-9]+$'
           then (old.metadata->>'size')::bigint else 0 end)
       + v_size > 50::bigint*1024*1024*1024) then
    raise exception 'storage_limit_exceeded';
  end if;
  return new;
end $$;
create or replace function public.billing_guard_project_write()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_project_id uuid; v_company_id uuid; v_status text; v_subject uuid;
begin
  if tg_op='DELETE' and tg_table_name='worker_report_upload_reservations' then return old; end if;
  if tg_op='UPDATE' and tg_table_name in ('worker_links','client_links') then
    if (to_jsonb(new)-'last_used_at'-'revoked_at')=(to_jsonb(old)-'last_used_at'-'revoked_at')
       and (old.revoked_at is null or new.revoked_at is not null) then
      return new;
    end if;
  end if;
  if tg_table_name='projects' then
    if tg_op='DELETE' then v_company_id:=old.company_id; else v_company_id:=new.company_id; end if;
  else
    if tg_table_name='stage_history' then
      if tg_op='DELETE' then v_subject:=old.project_stage_id; else v_subject:=new.project_stage_id; end if;
      select ps.project_id into v_project_id from public.project_stages ps where ps.id=v_subject;
    elsif tg_table_name='worker_report_upload_reservations' then
      if tg_op='DELETE' then v_subject:=old.worker_link_id; else v_subject:=new.worker_link_id; end if;
      select wl.project_id into v_project_id from public.worker_links wl where wl.id=v_subject;
    else
      if tg_op='DELETE' then v_project_id:=old.project_id; else v_project_id:=new.project_id; end if;
    end if;
    if v_project_id is not null then
      select p.company_id,p.status into v_company_id,v_status from public.projects p where p.id=v_project_id;
    end if;
    if v_company_id is null then
      if tg_op='DELETE' then return old; end if; -- parent already gone (cascade delete)
      raise exception 'project_not_found';
    end if;
  end if;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  -- A paused object is read-only until the owner resumes it (pausing stops billing, so work must stop too).
  if tg_table_name<>'projects' and v_status='paused' then raise exception 'project_paused'; end if;
  if tg_table_name='projects' and tg_op<>'DELETE' then
    if tg_op='UPDATE' and new.company_id is distinct from old.company_id then raise exception 'project_company_immutable'; end if;
    if new.status<>'completed' and (tg_op='INSERT' or old.status='completed') then
      perform pg_advisory_xact_lock(hashtextextended('company-projects:'||new.company_id::text,0));
      if (select count(*) from public.projects p where p.company_id=new.company_id and p.status<>'completed')>=10 then
        raise exception 'active_project_limit';
      end if;
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

drop policy if exists photos_delete on public.photos;
create policy photos_delete on public.photos for delete to authenticated using
 (public.has_project_access(project_id) and (public.current_user_role()='gc' or uploaded_by=auth.uid()) and report_id is null);

notify pgrst,'reload schema';

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(5);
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

insert into public.photos(project_id,storage_path,uploaded_by) values('ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000011/foreign.jpg','ec000000-0000-4000-8000-000000000003');
insert into public.worker_report_upload_reservations(worker_link_id,client_request_id)
 values('ec000000-0000-4000-8000-000000000015','ee000000-0000-4000-8000-000000000009');
create temporary table qa_storage_cleanup (like storage.objects including defaults);
create trigger qa_storage_cleanup_guard before delete on qa_storage_cleanup for each row execute function public.guard_project_photo_storage();
grant select,delete on qa_storage_cleanup to authenticated;
insert into qa_storage_cleanup(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010'::text||'/orphan.jpg','{"size":12}');
update public.projects set status='paused' where id='ec000000-0000-4000-8000-000000000010';
update public.companies set payment_status='trial',trial_ends_at=now()-interval '1 day' where id='ec000000-0000-4000-8000-000000000001';
select lives_ok($$delete from public.worker_report_upload_reservations where worker_link_id='ec000000-0000-4000-8000-000000000015'$$,'expired trial allows reservation cleanup');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
select lives_ok($$delete from qa_storage_cleanup where bucket_id='project-photos' and name='ec000000-0000-4000-8000-000000000010'::text||'/orphan.jpg'$$,'Storage guard allows orphan cleanup after pause/expiry (isolated table, no Storage DELETE)' );
select is((select count(*) from qa_storage_cleanup where name='ec000000-0000-4000-8000-000000000010'::text||'/orphan.jpg'),0::bigint,'orphan removed');
select lives_ok($$delete from public.photos where project_id='ec000000-0000-4000-8000-000000000011'$$,'cross-tenant photo delete is a no-op');
reset role;
select set_config('request.jwt.claims','{}',true);
select is((select count(*) from public.photos where id='ec000000-0000-4000-8000-000000000023'),1::bigint,'report photo retained');

reset role;
select * from finish();

rollback;
