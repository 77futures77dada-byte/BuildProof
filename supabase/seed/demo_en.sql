-- Language-matched BuildProof demo seed: English.
-- Run the whole file in the Supabase SQL Editor after migrations 000–015.
-- Reset: rerun this file. Existing Auth passwords and link credentials are preserved.
-- A one-time result set returns the generated account password and link tokens; save them securely.
begin;
set local search_path = public, extensions, auth, storage;
create temporary table if not exists demo_credentials(email text, password text, worker_link_token text, client_link_token text) on commit preserve rows;
truncate table pg_temp.demo_credentials;

-- The SQL Editor runs as postgres. These SECURITY DEFINER link RPCs require service_role.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $demo$
declare
  v_language text := 'en';
  v_email text := 'demo-en@demo.buildproof.test';
  v_owner_id uuid := 'a1510000-0000-4000-8000-000000000003';
  v_company_id uuid := 'a1500000-0000-4000-8000-000000000003';
  v_project_ids uuid[] := array['a1520000-0000-4000-8000-000000000021'::uuid,'a1520000-0000-4000-8000-000000000022'::uuid,'a1520000-0000-4000-8000-000000000023'::uuid];
  v_password text := lower(replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''));
  v_password_hash text;
  v_existing_user boolean;
  v_worker_token text := lower(replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''));
  v_client_token text := lower(replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''));
  v_worker_link_id uuid;
  v_client_link_id uuid;
  v_stage_id uuid;
  v_report_id uuid;
  v_old_percent integer;
  v_new_percent integer;
  v_report_day integer;
  v_idx integer;
  v_text text;
  v_localized_values text[] := array[
    'Tartu Construction','Andres Tamm','Mart Sepp','Client — Vaksali 12','Mart Sepp — crew',
    'Tartu, Vaksali 12 · apartment renovation','Elva, Kooli 5 · new house','Võru, Jüri 8 · roof renovation',
    'Tartu, Vaksali 12','Elva, Kooli 5','Võru, Jüri 8',
    'Plumbing pipes have not arrived','The delivery is late. Cap the pipe ends and keep the materials dry.','Supplier',
    'Inspect the base and remove standing water','Check the window delivery date','Clear materials from the walkway',
    'Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.',
    'Base inspection, photo 01','Base inspection, photo 02','Frame inspection, photo 03','Frame inspection, photo 04','Roof inspection, photo 05','Roof inspection, photo 06'
  ];
  v_project_names text[] := array['Tartu, Vaksali 12 · apartment renovation','Elva, Kooli 5 · new house','Võru, Jüri 8 · roof renovation'];
  v_project_addresses text[] := array['Tartu, Vaksali 12','Elva, Kooli 5','Võru, Jüri 8'];
  v_task_titles text[] := array['Inspect the base and remove standing water','Check the window delivery date','Clear materials from the walkway'];
  v_report_comments text[] := array['Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.','Mart Sepp: work completed; measurements attached.'];
  v_photo_captions text[] := array['Base inspection, photo 01','Base inspection, photo 02','Frame inspection, photo 03','Frame inspection, photo 04','Roof inspection, photo 05','Roof inspection, photo 06'];
  v_progress integer[][] := array[array[50,50,50,0,0,0,0], array[25,0,0,0,0,0,0], array[100,70,30,0,0,0,0]];
  v_report_days integer[] := array[12,10,8,6,4,2];
begin
  -- Validate all localized demo copy before touching stored data.
  foreach v_text in array v_localized_values loop
    if v_language='ru' and v_text ~ '[A-Za-z]' then
      raise exception 'Russian demo text contains Latin characters: %',v_text;
    end if;
    if v_language in ('et','en') and v_text ~ '[А-Яа-яЁё]' then
      raise exception 'Non-Russian demo text contains Cyrillic characters: %',v_text;
    end if;
    if v_text ~* '(^|[^[:alpha:]])(test|тест)([^[:alpha:]]|$)' then
      raise exception 'Demo text contains a forbidden test word';
    end if;
  end loop;

  -- Refuse to take over an ID or login that is not this seed's own account.
  if exists(select 1 from auth.users u where lower(u.email)=v_email and u.id<>v_owner_id) then
    raise exception 'Demo login is already attached to another Auth user';
  end if;
  if exists(select 1 from auth.users u where u.id=v_owner_id and lower(u.email)<>v_email) then
    raise exception 'Reserved demo Auth ID belongs to another login';
  end if;
  if exists(select 1 from public.profiles p where p.id=v_owner_id and p.company_id is not null and p.company_id<>v_company_id) then
    raise exception 'Reserved demo owner already belongs to another company';
  end if;
  if exists(select 1 from public.companies c where c.id=v_company_id)
    and not exists(select 1 from public.profiles p join auth.users u on u.id=p.id
      where p.id=v_owner_id and p.company_id=v_company_id and p.role='gc' and lower(u.email)=v_email) then
    raise exception 'Reserved demo company is not owned by its demo login';
  end if;
  if exists(select 1 from public.projects p where p.id=any(v_project_ids) and p.company_id<>v_company_id) then
    raise exception 'Reserved demo project ID belongs to another company';
  end if;

  insert into public.companies(id,name,trial_ends_at,payment_status)
    values(v_company_id,'Tartu Construction',now()+interval '30 days','trial')
    on conflict(id) do update set name=excluded.name,trial_ends_at=excluded.trial_ends_at,payment_status='trial';

  v_existing_user := exists(select 1 from auth.users where id=v_owner_id);
  v_password_hash := crypt(v_password,gen_salt('bf'));
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
      confirmation_token,recovery_token,email_change_token_new,email_change)
    values('00000000-0000-0000-0000-000000000000',v_owner_id,'authenticated','authenticated',v_email,v_password_hash,now(),
      '{"provider":"email","providers":["email"]}',jsonb_build_object('full_name','Andres Tamm'),now(),now(),
      '','','','')
    on conflict(id) do update set instance_id=excluded.instance_id,encrypted_password=auth.users.encrypted_password,
      email_confirmed_at=coalesce(auth.users.email_confirmed_at,excluded.email_confirmed_at),
      raw_app_meta_data=excluded.raw_app_meta_data,raw_user_meta_data=excluded.raw_user_meta_data,
      confirmation_token=coalesce(auth.users.confirmation_token,''),recovery_token=coalesce(auth.users.recovery_token,''),
      email_change_token_new=coalesce(auth.users.email_change_token_new,''),email_change=coalesce(auth.users.email_change,''),updated_at=now();
  if exists(select 1 from auth.identities i where i.provider='email' and i.provider_id=v_owner_id::text and i.user_id<>v_owner_id) then
    raise exception 'Reserved demo identity belongs to another Auth user';
  end if;
  insert into auth.identities(provider_id,user_id,identity_data,provider,created_at,updated_at)
    values(v_owner_id::text,v_owner_id,jsonb_build_object('sub',v_owner_id::text,'email',v_email,'email_verified',true),
      'email',now(),now())
    on conflict(provider_id,provider) do update set user_id=excluded.user_id,
      identity_data=excluded.identity_data,updated_at=now();
  insert into public.profiles(id,company_id,full_name,role,locale)
    values(v_owner_id,v_company_id,'Andres Tamm','gc',v_language)
    on conflict(id) do update set company_id=excluded.company_id,full_name=excluded.full_name,role='gc',locale=excluded.locale;
  perform public.assert_company_email(v_company_id,v_email);
  if (not v_existing_user and not exists(select 1 from auth.users u where u.id=v_owner_id and crypt(v_password,u.encrypted_password)=u.encrypted_password))
    or not exists(select 1 from auth.identities i where i.user_id=v_owner_id and i.provider='email') then
    raise exception 'Demo Auth login verification failed';
  end if;

  for v_idx in 1..3 loop
    insert into public.projects(id,company_id,name,address,deadline,budget,status,review_threshold,stale_report_threshold_days)
    values(v_project_ids[v_idx],v_company_id,v_project_names[v_idx],v_project_addresses[v_idx],
      current_date + (array[30,60,90])[v_idx],null,'active',25,7)
    on conflict(id) do update set name=excluded.name,address=excluded.address,deadline=excluded.deadline,
      budget=null,status='active',review_threshold=25,stale_report_threshold_days=7
      where public.projects.company_id=excluded.company_id;
    if not exists(select 1 from public.projects p where p.id=v_project_ids[v_idx] and p.company_id=v_company_id) then
      raise exception 'Demo project ownership check failed';
    end if;
    insert into public.project_stages(project_id,stage_template_id)
      select v_project_ids[v_idx],st.id from public.stage_templates st on conflict(project_id,stage_template_id) do nothing;
  end loop;
  if (select count(*) from public.project_stages ps where ps.project_id=any(v_project_ids))<>21 then
    raise exception 'Expected seven stage templates for each of the three demo projects';
  end if;

  -- Replace only generated rows attached to the three reserved demo projects.
  delete from public.stage_history where project_stage_id in (select id from public.project_stages where project_id=any(v_project_ids));
  delete from public.photos where project_id=any(v_project_ids);
  delete from public.stage_reports where project_id=any(v_project_ids);
  delete from public.issues where project_id=any(v_project_ids);
  delete from public.tasks where project_id=any(v_project_ids);
  delete from public.project_access where project_id=any(v_project_ids);
  -- Preserve existing link IDs, hashes and expiry dates.

  insert into public.project_access(project_id,user_id) select unnest(v_project_ids),v_owner_id;

  update public.project_stages ps set progress_percent=v_progress[array_position(v_project_ids,ps.project_id)][st.sort_order],
    updated_at=now(),updated_by=v_owner_id,created_at=now()
  from public.stage_templates st where st.id=ps.stage_template_id and ps.project_id=any(v_project_ids);
  -- Project 2 has one stage with no report for 30 days, beyond the seven-day threshold.
  update public.project_stages ps set created_at=now()-interval '30 days'
  from public.stage_templates st where ps.project_id=v_project_ids[2] and st.id=ps.stage_template_id and st.sort_order=1;

  select id into v_worker_link_id from public.worker_links where project_id=v_project_ids[1] and revoked_at is null and expires_at>now() order by created_at limit 1;
  if v_worker_link_id is null then
  v_worker_link_id := public.create_worker_link(v_project_ids[1],v_owner_id,'Mart Sepp — crew',encode(digest(v_worker_token,'sha256'),'hex'),now()+interval '30 days');
  else v_worker_token:=null; end if;

  -- Six confirmed, photo-linked reports with the same percentages and relative dates in all locales.
  for v_idx in 1..6 loop
    select ps.id,ps.progress_percent into v_stage_id,v_old_percent
    from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
    where ps.project_id=v_project_ids[1] and st.sort_order=case when v_idx<=2 then 1 when v_idx<=4 then 2 else 3 end;
    v_new_percent := case when mod(v_idx,2)=1 then 25 else 50 end;
    v_report_day := v_report_days[v_idx];
    v_report_id := gen_random_uuid();
    insert into public.stage_reports(id,project_stage_id,project_id,reporter_id,worker_link_id,old_percent,new_percent,comment,
      created_at,status,confirmed_percent,reviewed_by,reviewed_at,claimed_percent,previous_confirmed_percent,
      taken_at,device_time,uploaded_at)
    values(v_report_id,v_stage_id,v_project_ids[1],null,v_worker_link_id,v_new_percent-25,v_new_percent,v_report_comments[v_idx],
      now()-make_interval(days=>v_report_day),'confirmed',v_new_percent,v_owner_id,now()-make_interval(days=>v_report_day),
      v_new_percent,v_new_percent-25,now()-make_interval(days=>v_report_day),now()-make_interval(days=>v_report_day),
      now()-make_interval(days=>v_report_day));
    insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,changed_at,report_id)
    values(v_stage_id,v_new_percent-25,v_new_percent,v_owner_id,now()-make_interval(days=>v_report_day),v_report_id);
    insert into public.photos(project_id,project_stage_id,storage_path,caption,uploaded_by,uploaded_at,report_id)
    values(v_project_ids[1],v_stage_id,v_project_ids[1]::text||'/demo-placeholder/'||v_language||'-'||lpad(v_idx::text,2,'0')||'.jpg',
      v_photo_captions[v_idx],null,now()-make_interval(days=>v_report_day),v_report_id);
  end loop;

  -- One overdue task belongs to the stale stage; the issue is the only urgent one.
  insert into public.issues(project_id,title,description,priority,responsible_party,status,due_date,created_by,created_at)
  values(v_project_ids[1],'Plumbing pipes have not arrived','The delivery is late. Cap the pipe ends and keep the materials dry.','high','Supplier','open',current_date+1,v_owner_id,now()-interval '1 day');
  insert into public.tasks(project_id,project_stage_id,title,assigned_to,deadline,status,created_by,created_at)
  select v_project_ids[2],ps.id,v_task_titles[1],v_owner_id,current_date-2,'todo',v_owner_id,now()-interval '2 days'
  from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
  where ps.project_id=v_project_ids[2] and st.sort_order=1;
  insert into public.tasks(project_id,project_stage_id,title,assigned_to,deadline,status,created_by,created_at)
  select v_project_ids[1],ps.id,v_task_titles[2],v_owner_id,current_date+4,'in_progress',v_owner_id,now()-interval '1 day'
  from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
  where ps.project_id=v_project_ids[1] and st.sort_order=2;
  insert into public.tasks(project_id,project_stage_id,title,assigned_to,deadline,status,created_by,created_at)
  select v_project_ids[3],ps.id,v_task_titles[3],v_owner_id,current_date+8,'todo',v_owner_id,now()
  from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
  where ps.project_id=v_project_ids[3] and st.sort_order=3;

  select id into v_client_link_id from public.client_links where project_id=v_project_ids[1] and revoked_at is null and expires_at>now() order by created_at limit 1;
  if v_client_link_id is null then
  v_client_link_id := public.create_client_link(v_project_ids[1],v_owner_id,'Client — Vaksali 12',encode(digest(v_client_token,'sha256'),'hex'),now()+interval '30 days');
  else v_client_token:=null; end if;

  -- Database-side alphabet/placeholder test, scoped only to this seed's own rows.
  for v_text in
    select c.name from public.companies c where c.id=v_company_id
    union all select p.name from public.projects p where p.id=any(v_project_ids)
    union all select p.address from public.projects p where p.id=any(v_project_ids)
    union all select i.title from public.issues i where i.project_id=any(v_project_ids)
    union all select i.description from public.issues i where i.project_id=any(v_project_ids)
    union all select i.responsible_party from public.issues i where i.project_id=any(v_project_ids)
    union all select t.title from public.tasks t where t.project_id=any(v_project_ids)
    union all select sr.comment from public.stage_reports sr where sr.project_id=any(v_project_ids)
    union all select ph.caption from public.photos ph where ph.project_id=any(v_project_ids)
    union all select wl.display_name from public.worker_links wl where wl.id=v_worker_link_id
    union all select cl.display_name from public.client_links cl where cl.id=v_client_link_id
  loop
    if v_language='ru' and v_text ~ '[A-Za-z]' then raise exception 'Russian demo data contains Latin characters: %',v_text; end if;
    if v_language in ('et','en') and v_text ~ '[А-Яа-яЁё]' then raise exception 'Demo data contains Cyrillic characters: %',v_text; end if;
    if v_text ~* '(^|[^[:alpha:]])(test|тест)([^[:alpha:]]|$)' then raise exception 'Demo data contains a forbidden test word'; end if;
  end loop;
  if (select count(*) from public.projects where company_id=v_company_id and id=any(v_project_ids))<>3
     or (select count(*) from public.issues where project_id=any(v_project_ids) and priority='high')<>1
     or (select count(*) from public.worker_links where project_id=any(v_project_ids))<1
     or (select count(*) from public.client_links where project_id=any(v_project_ids))<1
     or (select count(*) from public.stage_reports where project_id=any(v_project_ids) and status='confirmed')<6
     or (select count(*) from public.photos ph join public.stage_reports sr on sr.id=ph.report_id
         where sr.project_id=any(v_project_ids) and sr.status='confirmed' and ph.storage_path like '%/demo-placeholder/%')<6
     or not exists(select 1 from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
         where ps.project_id=v_project_ids[2] and st.sort_order=1 and ps.created_at<now()-interval '7 days') then
    raise exception 'Demo data structure check failed';
  end if;

  update public.projects set responsible_gc_id=v_owner_id where id=any(v_project_ids);
  perform public.seed_demo_pending_reports(v_company_id);
  if v_existing_user then v_password:=null; end if;
  insert into pg_temp.demo_credentials(email,password,worker_link_token,client_link_token)
  values(v_email,v_password,v_worker_token,v_client_token);
end
$demo$;

-- This result grid is the only place the generated password and raw link tokens are exposed.
commit;
select email,password,worker_link_token,client_link_token from pg_temp.demo_credentials;