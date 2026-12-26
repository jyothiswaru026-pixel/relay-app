-- ============================================================================
-- Relay Messaging Application — Optional Storage Buckets & Policies
-- Run in Supabase SQL Editor after 001_relay_schema.sql if storing avatars
-- and group photos in Supabase Storage.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('group-photos', 'group-photos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- Avatars: authenticated users can read all avatars, and only upload/modify their own folder (<auth.uid()>/...)
drop policy if exists "avatars_read_authenticated" on storage.objects;
create policy "avatars_read_authenticated"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Group Photos: readable by authenticated users; uploaded/updated by group admins (<group_id>/...)
drop policy if exists "group_photos_read_authenticated" on storage.objects;
create policy "group_photos_read_authenticated"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'group-photos');

drop policy if exists "group_photos_insert_admin" on storage.objects;
create policy "group_photos_insert_admin"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'group-photos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_group_admin((storage.foldername(name))[1]::uuid, auth.uid())
  );

drop policy if exists "group_photos_update_admin" on storage.objects;
create policy "group_photos_update_admin"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'group-photos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_group_admin((storage.foldername(name))[1]::uuid, auth.uid())
  );
