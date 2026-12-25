begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(23);

insert into public.companies(id,name,trial_ends_at,payment_status) values
 ('91000000-0000-4000-8000-000000000001','Reminder A',now()+interval '30 days','trial'),
 ('91000000-0000-4000-8000-000000000002','Reminder B',now()+interval '30 days','trial');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('92000000-0000-4000-8000-000000000001','authenticated','authenticated','owner-a@reminder.test','',now(),'{}','{}',now(),now()),
 ('92000000-0000-4000-8000-000000000002','authenticated','authenticated','foreman-a@reminder.test','',now(),'{}','{}',now(),now()),
 ('92000000-0000-4000-8000-000000000003','authenticated','authenticated','owner-b@reminder.test','',now(),'{}','{}',now(),now()),
 ('92000000-0000-4000-8000-000000000004','authenticated','authenticated','client-a@reminder.test','',now(),'{}','{}',now(),now());
-- Historical client fixture only; application checks run with the trigger enabled.
alter table public.profiles disable trigger profiles_reject_client_role;
insert into public.profiles(id,company_id,full_name,role) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','Owner A','gc'),
 ('92000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000001','Foreman A','foreman'),
 ('92000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000002','Owner B','gc'),
 ('92000000-0000-4000-8000-000000000004','91000000-0000-4000-8000-000000000001','Client A','client');
alter table public.profiles enable trigger profiles_reject_client_role;
insert into public.projects(id,company_id,name,created_at) values
 ('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','A old site',now()-interval '12 days'),
 ('93000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000001','A new site',now()-interval '2 days'),
 ('93000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000002','B site',now()-interval '20 days');
insert into public.project_stages(id,project_id,stage_template_id,created_at,pause_reason)
select '94000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',id,now()-interval '12 days',null
 from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id,created_at,pause_reason)
select '94000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000001',id,now()-interval '12 days','planned pause'
 from public.stage_templates where sort_order=2;
insert into public.project_stages(id,project_id,stage_template_id,created_at)
select '94000000-0000-4000-8000-000000000003','93000000-0000-4000-8000-000000000002',id,now()-interval '2 days'
 from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id,created_at)
select '94000000-0000-4000-8000-000000000004','93000000-0000-4000-8000-000000000001',id,now()-interval '12 days'
 from public.stage_templates where sort_order=3;
insert into public.project_access(project_id,user_id) values
 ('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002');
insert into public.stage_reports(id,project_stage_id,project_id,reporter_id,old_percent,new_percent,status,confirmed_percent,uploaded_at) values
 ('95000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002',10,40,'pending',10,now()-interval '25 hours'),
 ('95000000-0000-4000-8000-000000000002','94000000-0000-4000-8000-000000000003','93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000002',0,50,'pending',0,now()-interval '49 hours'),
 ('95000000-0000-4000-8000-000000000003','94000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002',0,10,'accepted',10,now()-interval '10 days');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000001","email":"owner-a@reminder.test","role":"authenticated"}',true);
select set_config('search_path','public,extensions',true);
select is((select count(*) from public.pending_report_queue()),2::bigint,'GC sees both pending reports in the firm');
select is((select escalation from public.pending_report_queue() where report_id='95000000-0000-4000-8000-000000000001'),'foreman'::text,'24-hour report escalates to foreman');
select is((select escalation from public.pending_report_queue() where report_id='95000000-0000-4000-8000-000000000002'),'owner'::text,'48-hour report escalates to owner');
select is((public.reminder_badge_counts()->>'pending_count')::integer,2,'GC badge counts pending reports');
select is((public.reminder_badge_counts()->>'pending_24h_count')::integer,2,'GC badge counts 24-hour escalations');
select is((public.reminder_badge_counts()->>'pending_48h_count')::integer,1,'GC badge counts 48-hour escalations');
select is((select is_stale from public.stale_report_queue() where item_type='project' and project_id='93000000-0000-4000-8000-000000000001'),true,'project is stale from its latest accepted report');
select is((select is_stale from public.stale_report_queue() where item_type='stage' and stage_id='94000000-0000-4000-8000-000000000001'),true,'stage is stale from its latest accepted report');
select is((select no_report_yet from public.stale_report_queue() where item_type='stage' and stage_id='94000000-0000-4000-8000-000000000003'),true,'stage with no accepted report is explicitly marked');
select is((select no_report_yet and is_stale from public.stale_report_queue() where item_type='stage' and stage_id='94000000-0000-4000-8000-000000000004'),true,'old stage without reports is stale, not treated as fresh');
select is((select pause_active and not is_stale from public.stale_report_queue() where stage_id='94000000-0000-4000-8000-000000000002'),true,'planned stage pause suppresses stale flag');
select is(public.set_stale_report_threshold('93000000-0000-4000-8000-000000000002',1),1,'GC can configure a one-day threshold');
select is((select is_stale from public.stale_report_queue() where item_type='project' and project_id='93000000-0000-4000-8000-000000000002'),true,'configured threshold changes stale state');
select throws_ok($$select public.set_stale_report_threshold('93000000-0000-4000-8000-000000000001',0)$$,'P0001','threshold_out_of_range','threshold below one day is rejected');
select throws_ok($$select public.set_stale_report_threshold('93000000-0000-4000-8000-000000000003',7)$$,'P0001','project_not_found','GC cannot configure a foreign firm project');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000002","email":"foreman-a@reminder.test","role":"authenticated"}',true);
select is((select count(*) from public.pending_report_queue()),1::bigint,'foreman only sees assigned project queue');
select is((public.reminder_badge_counts()->>'pending_count')::integer,1,'foreman badge uses assigned project scope');
select throws_ok($$select public.set_stale_report_threshold('93000000-0000-4000-8000-000000000001',5)$$,'P0001','forbidden','foreman cannot change firm threshold');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000003","email":"owner-b@reminder.test","role":"authenticated"}',true);
select is((select count(*) from public.pending_report_queue()),0::bigint,'foreign firm owner sees no pending reports');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000004","email":"client-a@reminder.test","role":"authenticated"}',true);
select throws_ok($$select * from public.pending_report_queue()$$,'P0001','forbidden','client cannot access reminder queue');
reset role;

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select is(public.refresh_reminder_email_queue(),3,'service function seeds 24-hour foreman and 48-hour owner outbox rows');
select is((select count(*) from public.reminder_email_outbox where status='waiting_mail'),3::bigint,'mail outbox remains in waiting_mail state');
select is(public.refresh_reminder_email_queue(),0,'refresh is idempotent and does not duplicate waiting rows');
reset role;

select * from finish();
rollback;
