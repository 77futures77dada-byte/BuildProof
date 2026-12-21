begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
set local timezone='Pacific/Honolulu';
reset role;
select set_config('request.jwt.claims','{}',true);
select plan(77);

-- Deterministic Tallinn boundaries, independent of the SQL session timezone.

select is(public.stage_deadline_overdue_days(date '2027-01-30',50,'active',null,null,'2027-01-30 21:59:59+00'),0,'winter due day ends at Tallinn midnight');

select is(public.stage_deadline_overdue_days(date '2027-01-30',50,'active',null,null,'2027-01-30 22:00:00+00'),1,'winter next Tallinn day starts before UTC midnight');

select is(public.stage_deadline_overdue_days(date '2027-07-30',50,'active',null,null,'2027-07-30 20:59:59+00'),0,'summer due day still on time');

select is(public.stage_deadline_overdue_days(date '2027-07-30',50,'active',null,null,'2027-07-30 21:00:00+00'),1,'summer next day uses DST offset');

select is(public.stage_deadline_overdue_days(date '2027-03-27',50,'active',null,null,'2027-03-28 21:00:00+00'),2,'DST spring short day counts as a calendar day');

select is(public.stage_deadline_overdue_days(date '2027-10-30',50,'active',null,null,'2027-10-31 22:00:00+00'),2,'DST autumn long day counts as a calendar day');

select is(public.stage_deadline_overdue_days(null,50,'active',null,null,'2027-01-31 12:00:00+00'),0,'optional deadline has no overdue days');

select is(public.stage_deadline_overdue_days(date '2027-01-01',100,'active',null,null,'2027-01-31 12:00:00+00'),0,'completed stage is not overdue');

select is(public.stage_deadline_overdue_days(date '2027-01-01',50,'paused',null,null,'2027-01-31 12:00:00+00'),0,'paused project is not actionable');

select is(public.stage_deadline_overdue_days(date '2027-01-01',50,'active','Waiting',null,'2027-01-31 12:00:00+00'),0,'indefinite stage pause suppresses overdue');

select is(public.stage_deadline_overdue_days(date '2027-01-01',50,'active',null,date '2027-01-31','2027-01-31 12:00:00+00'),0,'paused until date is inclusive');

select is(public.stage_deadline_overdue_days(date '2027-01-30',50,'active',null,date '2027-01-30','2027-01-31 12:00:00+00'),1,'expired dated pause resumes overdue');

insert into public.companies(id,name,payment_status,trial_ends_at) values
 ('ed310000-0000-4000-8000-000000000001','QA 031 A','active',now()+interval '10 days'),
 ('ed310000-0000-4000-8000-000000000002','QA 031 B','active',now()+interval '10 days');

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('ed310000-0000-4000-8000-000000000003','owner@qa031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000004','foreman@qa031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000005','worker@qa031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000006','owner@other031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000007','unassigned@qa031.test',now(),'{}','{}');

insert into public.profiles(id,company_id,role,full_name) values
 ('ed310000-0000-4000-8000-000000000003','ed310000-0000-4000-8000-000000000001','gc','QA 031 gc'),
 ('ed310000-0000-4000-8000-000000000004','ed310000-0000-4000-8000-000000000001','foreman','QA 031 foreman'),
 ('ed310000-0000-4000-8000-000000000005','ed310000-0000-4000-8000-000000000001','worker','QA 031 worker'),
 ('ed310000-0000-4000-8000-000000000006','ed310000-0000-4000-8000-000000000002','gc','QA 031 gc'),
 ('ed310000-0000-4000-8000-000000000007','ed310000-0000-4000-8000-000000000001','foreman','QA 031 foreman');

insert into public.projects(id,company_id,name) values
 ('ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000001','QA 031 Assigned'),
 ('ed310000-0000-4000-8000-000000000011','ed310000-0000-4000-8000-000000000001','QA 031 Unassigned'),
 ('ed310000-0000-4000-8000-000000000012','ed310000-0000-4000-8000-000000000002','QA 031 Foreign'),
 ('ed310000-0000-4000-8000-000000000013','ed310000-0000-4000-8000-000000000001','QA 031 Paused'),
 ('ed310000-0000-4000-8000-000000000014','ed310000-0000-4000-8000-000000000001','QA 031 Completed');

insert into public.project_access(project_id,user_id) values ('ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000004'),('ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000005');

insert into public.project_stages(id,project_id,custom_name,progress_percent,due_date,pause_reason,paused_until) values
 ('ed310000-0000-4000-8000-000000000020','ed310000-0000-4000-8000-000000000010','Overdue',50,(now() at time zone 'Europe/Tallinn')::date-2,null,null),
 ('ed310000-0000-4000-8000-000000000021','ed310000-0000-4000-8000-000000000010','Due today',50,(now() at time zone 'Europe/Tallinn')::date,null,null),
 ('ed310000-0000-4000-8000-000000000022','ed310000-0000-4000-8000-000000000010','Future',50,(now() at time zone 'Europe/Tallinn')::date+1,null,null),
 ('ed310000-0000-4000-8000-000000000023','ed310000-0000-4000-8000-000000000010','No date',0,null,null,null),
 ('ed310000-0000-4000-8000-000000000024','ed310000-0000-4000-8000-000000000010','Done',100,(now() at time zone 'Europe/Tallinn')::date-2,null,null),
 ('ed310000-0000-4000-8000-000000000025','ed310000-0000-4000-8000-000000000010','Pause reason',50,(now() at time zone 'Europe/Tallinn')::date-2,'Waiting',null),
 ('ed310000-0000-4000-8000-000000000026','ed310000-0000-4000-8000-000000000010','Pause date',50,(now() at time zone 'Europe/Tallinn')::date-2,null,(now() at time zone 'Europe/Tallinn')::date),
 ('ed310000-0000-4000-8000-000000000027','ed310000-0000-4000-8000-000000000010','Pause ended',50,(now() at time zone 'Europe/Tallinn')::date-2,null,(now() at time zone 'Europe/Tallinn')::date-1),
 ('ed310000-0000-4000-8000-000000000028','ed310000-0000-4000-8000-000000000011','Owner only',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000029','ed310000-0000-4000-8000-000000000012','Other company',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000030','ed310000-0000-4000-8000-000000000013','Paused project',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000031','ed310000-0000-4000-8000-000000000014','Completed project',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000032','ed310000-0000-4000-8000-000000000010','Fresh report overdue',50,(now() at time zone 'Europe/Tallinn')::date-1,null,null);

insert into public.worker_links(id,project_id,created_by,display_name,token_hash,expires_at) values
 ('ed310000-0000-4000-8000-000000000040','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000003','QA 031 Mart',repeat('3',64),now()+interval '10 days');

insert into public.stage_reports(id,project_id,project_stage_id,reporter_id,worker_link_id,old_percent,new_percent,claimed_percent,previous_confirmed_percent,confirmed_percent,status,uploaded_at) values
 ('ed310000-0000-4000-8000-000000000050','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000020',null,'ed310000-0000-4000-8000-000000000040',0,50,50,0,50,'pending',now()-interval '49 hours'),
 ('ed310000-0000-4000-8000-000000000051','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000020','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000052','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000021','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000053','ed310000-0000-4000-8000-000000000011','ed310000-0000-4000-8000-000000000028','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000054','ed310000-0000-4000-8000-000000000012','ed310000-0000-4000-8000-000000000029','ed310000-0000-4000-8000-000000000006',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000055','ed310000-0000-4000-8000-000000000013','ed310000-0000-4000-8000-000000000030','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000056','ed310000-0000-4000-8000-000000000014','ed310000-0000-4000-8000-000000000031','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000057','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000032','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'accepted',now()-interval '0 hours');

update public.projects set status='paused' where id='ed310000-0000-4000-8000-000000000013';
update public.projects set status='completed' where id='ed310000-0000-4000-8000-000000000014';

-- The SQL Editor bundle reapplies 031 here, with deadlines and pending reports present.
-- EDITOR_REAPPLY_031_WITH_FIXTURES

select ok((select relrowsecurity from pg_class where oid='public.project_stages'::regclass),'stage table retains RLS');

select ok(not has_column_privilege('authenticated','public.project_stages','due_date','UPDATE'),'direct deadline update privilege remains closed');

select throws_ok($$update public.project_stages set due_date='infinity'::date where id='ed310000-0000-4000-8000-000000000023'$$,'23514','new row for relation "project_stages" violates check constraint "project_stages_due_date_check"','table constraint rejects nonfinite dates');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000003","email":"owner@qa031.test"}',true);

select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),null::date,'deadline is optional');

select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',(now() at time zone 'Europe/Tallinn')::date+5),(now() at time zone 'Europe/Tallinn')::date+5,'owner sets deadline');

select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),(now() at time zone 'Europe/Tallinn')::date+5,'deadline persisted and readable through RLS');

select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',null),null::date,'owner clears deadline');

select is((select progress_percent from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),0,'scheduling does not change progress');

select is((select count(*) from public.stage_history where project_stage_id='ed310000-0000-4000-8000-000000000023'),0::bigint,'scheduling does not create field history');

select is((select updated_at=created_at from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),true,'scheduling does not fake a progress timestamp');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000023','infinity'::date)$$,'P0001','invalid_stage_due_date','setter rejects infinity');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',date '0001-01-01 BC')$$,'P0001','invalid_stage_due_date','setter rejects BC dates');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000029',null)$$,'P0001','forbidden','owner cannot write foreign company');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000999',null)$$,'P0001','forbidden','missing stage has same error as foreign stage');

select throws_ok($$update public.project_stages set due_date=null where id='ed310000-0000-4000-8000-000000000023'$$,'42501','permission denied for table project_stages','owner cannot bypass RPC');

select is((select count(*) from public.project_stages where id='ed310000-0000-4000-8000-000000000029'),0::bigint,'RLS hides foreign deadline');

select is((select count(*) from public.pending_report_queue()),6::bigint,'pending queue keeps old rows and excludes foreign company');

select is((select stage_overdue_days from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),2,'pending report carries stage overdue days');

select is((select stage_due_date from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),(now() at time zone 'Europe/Tallinn')::date-2,'pending report carries deadline');

select is((select worker_display_name from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),'QA 031 Mart','worker name survives queue replacement');

select is((select escalation from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),'owner','review escalation stays separate from deadline');

select is((select stage_is_overdue from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000052'),false,'due today is not overdue');

select is((select stage_is_overdue from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000055'),false,'pending paused project does not signal overdue');

select is((select stage_is_overdue from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000056'),false,'pending completed project does not signal overdue');

select is((select stage_name from public.stale_report_queue() where stage_id='ed310000-0000-4000-8000-000000000020'),'Overdue','custom stage names survive stale queue replacement');

select is((select stage_is_overdue and not is_stale from public.stale_report_queue() where stage_id='ed310000-0000-4000-8000-000000000032'),true,'fresh report does not hide an overdue deadline');

select is((select count(*) from public.stale_report_queue() where item_type='project' and (stage_due_date is not null or stage_is_overdue or stage_overdue_days<>0)),0::bigint,'project rows do not duplicate stage overdue flags');

select is((select count(*) from public.stage_deadline_attention()),4::bigint,'attention counts stages once including one with no reports');

select is((select count(*) from public.stage_deadline_attention() where stage_id in ('ed310000-0000-4000-8000-000000000021','ed310000-0000-4000-8000-000000000022','ed310000-0000-4000-8000-000000000023','ed310000-0000-4000-8000-000000000024','ed310000-0000-4000-8000-000000000025','ed310000-0000-4000-8000-000000000026','ed310000-0000-4000-8000-000000000029','ed310000-0000-4000-8000-000000000030','ed310000-0000-4000-8000-000000000031')),0::bigint,'future optional done paused and foreign stages excluded');

select is((select stage_overdue_days from public.stage_deadline_attention() where stage_id='ed310000-0000-4000-8000-000000000027'),2,'expired pause reappears in attention');

select is(public.reminder_badge_counts()->>'overdue_stage_count','4','badge counts stages not pending reports');

select is(public.reminder_badge_counts()->>'overdue_stage_project_count','2','badge counts affected projects once');

select is(public.reminder_badge_counts()->>'pending_count','6','existing pending badge preserved');

select is(public.reminder_badge_counts()->>'pending_48h_count','1','existing owner escalation badge preserved');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000030',null)$$,'P0001','project_paused','paused project cannot reschedule');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000031',null)$$,'P0001','project_completed','completed project cannot reschedule');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000004","email":"foreman@qa031.test"}',true);

select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',(now() at time zone 'Europe/Tallinn')::date),(now() at time zone 'Europe/Tallinn')::date,'assigned foreman can set deadline');

select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',null),null::date,'assigned foreman can clear deadline');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000028',null)$$,'P0001','forbidden','foreman cannot change unassigned project');

select is((select count(*) from public.project_stages where id='ed310000-0000-4000-8000-000000000028'),0::bigint,'RLS hides unassigned project deadline');

select is((select count(*) from public.pending_report_queue()),3::bigint,'foreman pending queue is assigned only');

select is((select count(*) from public.stage_deadline_attention()),3::bigint,'foreman attention is assigned only');

select is(public.reminder_badge_counts()->>'overdue_stage_count','3','foreman badge shares scope');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000007","email":"unassigned@qa031.test"}',true);

select is((select count(*) from public.stage_deadline_attention()),0::bigint,'unassigned foreman sees no attention rows');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','unassigned foreman cannot set deadline');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000005","email":"worker@qa031.test"}',true);

select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000020'),(now() at time zone 'Europe/Tallinn')::date-2,'assigned worker can read stage deadline through RLS');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','worker cannot set deadline');

select throws_ok($$select public.pending_report_queue()$$,'P0001','forbidden','worker denied pending_report_queue');

select throws_ok($$select public.stale_report_queue()$$,'P0001','forbidden','worker denied stale_report_queue');

select throws_ok($$select public.stage_deadline_attention()$$,'P0001','forbidden','worker denied stage_deadline_attention');

select throws_ok($$select public.reminder_badge_counts()$$,'P0001','forbidden','worker denied reminder_badge_counts');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000006","email":"owner@other031.test"}',true);

select is((select count(*) from public.stage_deadline_attention()),1::bigint,'other company owner sees only own overdue stage');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','other company cannot change deadline');

reset role;
select set_config('request.jwt.claims','{}',true);

update public.companies set payment_status='trial',trial_ends_at=now()-interval '1 second' where id='ed310000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000003","email":"owner@qa031.test"}',true);

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','company_read_only','expired trial cannot clear deadline');

select is((select count(*) from public.stage_deadline_attention()),4::bigint,'read-only firm retains attention data');

select is((select count(*) from public.pending_report_queue()),6::bigint,'read-only firm retains pending data');

select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000020'),(now() at time zone 'Europe/Tallinn')::date-2,'rejected write preserves deadline');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000004","email":"foreman@qa031.test"}',true);

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',(now() at time zone 'Europe/Tallinn')::date)$$,'P0001','company_read_only','foreman cannot bypass expired trial');

reset role;
select set_config('request.jwt.claims','{}',true);

set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);

select throws_ok($$select public.pending_report_queue()$$,'42501','permission denied for function pending_report_queue','anonymous denied pending_report_queue');

select throws_ok($$select public.stale_report_queue()$$,'42501','permission denied for function stale_report_queue','anonymous denied stale_report_queue');

select throws_ok($$select public.stage_deadline_attention()$$,'42501','permission denied for function stage_deadline_attention','anonymous denied stage_deadline_attention');

select throws_ok($$select public.reminder_badge_counts()$$,'42501','permission denied for function reminder_badge_counts','anonymous denied reminder_badge_counts');

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'42501','permission denied for function set_stage_due_date','anonymous cannot call setter');

reset role;
select set_config('request.jwt.claims','{}',true);

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000999","email":"missing@qa031.test"}',true);

select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','profileless session denied setter');

select throws_ok($$select public.stage_deadline_attention()$$,'P0001','forbidden','profileless session denied attention');

reset role;
select set_config('request.jwt.claims','{}',true);

select * from finish();
rollback;
