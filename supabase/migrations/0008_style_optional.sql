-- Dance styles (Bollywood, Commercial, ...) are no longer shown or collected.
alter table public.workshops alter column style drop not null;
alter table public.workshops alter column style set default null;
