-- 035: run after the preceding migration. Atomic and idempotent. No seed execution.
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

commit;
