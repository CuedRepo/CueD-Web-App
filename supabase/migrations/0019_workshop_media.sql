-- Workshop media (round 2, items B and F): an uploaded poster, the artist's Instagram handle, and which kind of
-- video a workshop has (an uploaded clip, a YouTube link or an Instagram link). Safe to run more than once.

alter table public.workshops
  add column if not exists poster_url text,
  add column if not exists artist_instagram text,      -- handle only, no @
  add column if not exists video_kind text;            -- worked out from video_url on save (lib/video.ts)

alter table public.workshops drop constraint if exists workshops_poster_url_len;
alter table public.workshops add constraint workshops_poster_url_len check (poster_url is null or length(poster_url) <= 500);
alter table public.workshops drop constraint if exists workshops_artist_instagram_format;
alter table public.workshops add constraint workshops_artist_instagram_format
  check (artist_instagram is null or artist_instagram ~ '^[A-Za-z0-9._]{1,30}$');
alter table public.workshops drop constraint if exists workshops_video_kind_check;
alter table public.workshops add constraint workshops_video_kind_check
  check (video_kind is null or video_kind in ('file', 'youtube', 'instagram'));

-- Backfill the kind for videos saved before this migration (same rules as parseVideo in lib/video.ts).
update public.workshops set video_kind = case
    when video_url ~* '^(https?://)?([a-z0-9-]+\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)/' then 'youtube'
    when video_url ~* '^(https?://)?([a-z0-9-]+\.)?instagram\.com/([A-Za-z0-9._]+/)?(p|reel|reels|tv)/' then 'instagram'
    when video_url ~* '/storage/v1/object/public/workshop-media/' or video_url ~* '\.(mp4|webm|mov)(\?.*)?$' then 'file'
    else null
  end
where video_url is not null and video_kind is null;

-- Workshops have no column grants (0009 grants the whole table and row-level security decides the rows),
-- so the new columns are readable by everyone and writable under the existing studio and admin rules.

-- Storage for posters and short choreo clips. Public read (the files are shown on public listings).
-- No insert/update/delete policies for anon or authenticated: uploads only go through signed upload URLs
-- that the server creates after checking the caller is a studio or the admin (POST /api/v1/studio/uploads).
-- Object paths are {studio_id}/{uuid}.{ext}.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workshop-media', 'workshop-media', true, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
