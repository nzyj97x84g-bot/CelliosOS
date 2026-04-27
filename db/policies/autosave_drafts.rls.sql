alter table autosave_drafts enable row level security;

create policy "Users can read own autosave drafts"
on autosave_drafts
for select
using (auth.uid() = user_id);

create policy "Users can insert own autosave drafts"
on autosave_drafts
for insert
with check (auth.uid() = user_id);

create policy "Users can update own autosave drafts"
on autosave_drafts
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own autosave drafts"
on autosave_drafts
for delete
using (auth.uid() = user_id);
