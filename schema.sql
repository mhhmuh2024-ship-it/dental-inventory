-- Dental inventory schema (run in Supabase SQL editor)

create table if not exists public.items (
  id            uuid primary key default gen_random_uuid(),
  item_no       integer not null unique,
  category      text,
  description   text not null,
  length        text,
  size          text,
  current_stock integer not null default 0 check (current_stock >= 0)
);

create table if not exists public.dentists (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  clinic_name text,
  phone       text
);

create table if not exists public.transactions (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid not null references public.items(id) on delete cascade,
  dentist_id uuid references public.dentists(id) on delete set null,
  type       text not null check (type in ('IN', 'OUT')),
  quantity   integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create index if not exists transactions_item_id_idx on public.transactions(item_id);
create index if not exists transactions_dentist_id_idx on public.transactions(dentist_id);

-- Keep current_stock in sync with transactions on INSERT and DELETE
create or replace function public.apply_transaction() returns trigger as $$
begin
  if (TG_OP = 'INSERT') then
    update public.items
       set current_stock = current_stock + (
         case when new.type = 'IN' then new.quantity else -new.quantity end
       )
     where id = new.item_id;
    return new;
  elsif (TG_OP = 'DELETE') then
    update public.items
       set current_stock = current_stock + (
         case when old.type = 'OUT' then old.quantity else -old.quantity end
       )
     where id = old.item_id;
    return old;
  end if;
  return null;
end;
$$ language plpgsql;

drop trigger if exists trg_apply_transaction on public.transactions;
create trigger trg_apply_transaction
after insert or delete on public.transactions
for each row execute function public.apply_transaction();

-- RLS: allow the anon key to read/write (tighten once you add auth)
alter table public.items enable row level security;
alter table public.dentists enable row level security;
alter table public.transactions enable row level security;

create policy "anon all items" on public.items for all using (true) with check (true);
create policy "anon all dentists" on public.dentists for all using (true) with check (true);
create policy "anon all transactions" on public.transactions for all using (true) with check (true);


-- If the items table already exists, run this instead:
-- alter table public.items add column if not exists category text;



