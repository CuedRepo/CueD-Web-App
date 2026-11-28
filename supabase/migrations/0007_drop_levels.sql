-- Skill levels (Beginner, Intermediate, ...) are no longer shown or collected.
alter table public.workshops drop column if exists level;
drop type if exists public.workshop_level;
