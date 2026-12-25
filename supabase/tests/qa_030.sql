begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(15);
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


insert into storage.objects(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010/block.jpg','{"size":12}');
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,status)
 values('ed300000-0000-4000-8000-000000000001','ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000014','ec000000-0000-4000-8000-000000000016',0,40,'pending');
insert into public.stage_history(project_stage_id,old_percent,new_percent,report_id)
 values('ec000000-0000-4000-8000-000000000014',0,40,'ed300000-0000-4000-8000-000000000001');
insert into public.photos(project_id,project_stage_id,storage_path,report_id)
 values('ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000014','ec000000-0000-4000-8000-000000000011/remove.jpg','ed300000-0000-4000-8000-000000000001');
insert into public.worker_report_upload_reservations(worker_link_id,client_request_id,report_id)
 values('ec000000-0000-4000-8000-000000000016','ed300000-0000-4000-8000-000000000002','ed300000-0000-4000-8000-000000000001');
update public.projects set status='paused' where id='ec000000-0000-4000-8000-000000000011';
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select lives_ok($$select public.begin_company_deletion('ec000000-0000-4000-8000-000000000001','QA operator')$$,'explicit deletion job created');
select is(public.company_can_write('ec000000-0000-4000-8000-000000000001'),false,'job freezes business writes');
select throws_ok($$select public.finalize_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000001'))$$,'P0001','storage_not_empty','SQL cannot delete company before Storage API removed bytes');
select lives_ok($$select public.begin_company_deletion('ec000000-0000-4000-8000-000000000002','QA operator')$$,'second company job created');
select lives_ok($$select public.finalize_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'))$$,'company without remaining files is deleted');
select is((select count(*) from public.projects where company_id='ec000000-0000-4000-8000-000000000002'),0::bigint,'company projects removed');
select is((select count(*) from public.stage_reports where id='ed300000-0000-4000-8000-000000000001'),0::bigint,'paused company reports removed');
select is((select count(*) from public.photos where project_id='ec000000-0000-4000-8000-000000000011'),0::bigint,'report photos removed before reports');
select is((select count(*) from public.profiles where company_id='ec000000-0000-4000-8000-000000000002'),0::bigint,'company profiles removed');
select is((select count(*) from public.worker_links where project_id='ec000000-0000-4000-8000-000000000011'),0::bigint,'links removed');
select is((select count(*) from storage.objects where name like 'ec000000-0000-4000-8000-000000000011/%'),0::bigint,'no company Storage files remain');
select throws_ok($$select public.complete_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'))$$,'P0001','deletion_incomplete','completion waits for Auth API');
delete from auth.users where id='ec000000-0000-4000-8000-000000000006';
select lives_ok($$select public.complete_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'))$$,'completion verified');
select is((select status from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'),'completed','audit survives company removal');
select ok(not has_function_privilege('authenticated','public.begin_company_deletion(uuid,text)','EXECUTE'),'tenant accounts cannot start company deletion');

select * from finish();
rollback;
