-- =============================================================
-- THE SPARTAN BOOSTER CLUB - database setup (Supabase)
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Safe to run once on a new, empty project.
-- =============================================================

create extension if not exists pgcrypto;

-- ---------- Who is an admin ----------
create table if not exists public.admins (email text primary key);
insert into public.admins (email) values ('thespartanboosterclub@spartanboosterclub.org')
  on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a
                 where a.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ---------- Tables ----------
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);
insert into public.settings (id, data) values (1, '{}'::jsonb) on conflict do nothing;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  price numeric(10,2) not null default 0 check (price >= 0),
  stock int not null default 0 check (stock >= 0),
  sizes text not null default '',
  option_label text not null default 'Size',          -- e.g. Size, Team, Color
  options jsonb not null default '[]'::jsonb,         -- [{label, photo}]
  photos jsonb not null default '[]'::jsonb,
  allow_preorder boolean not null default false,
  customizable boolean not null default false,
  custom_prompt text not null default '',
  visible boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_on date,
  date_text text not null default '',
  category text not null default 'booster' check (category in ('booster', 'community')),
  start_time text not null default '',
  end_time text not null default '',
  location text not null default '',
  description text not null default '',
  photo text not null default '',
  rsvp boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('poll','signup')),
  title text not null,
  description text not null default '',
  options jsonb not null default '[]'::jsonb,   -- [{label, capacity}]
  allow_other boolean not null default false,
  open boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.responses (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('poll','event')),
  target_id uuid not null,
  choice text not null default '',
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  headcount int not null default 1,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists responses_target on public.responses (target_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('feedback','contact')),
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  rating int check (rating between 1 and 5),
  category text not null default '',
  message text not null check (length(message) between 1 and 5000),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id bigint generated always as identity (start with 1001) primary key,
  created_at timestamptz not null default now(),
  name text not null,
  email text not null default '',
  phone text not null default '',
  items jsonb not null,
  total numeric(10,2) not null,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','paid','picked_up','cancelled')),
  note text not null default ''
);

-- Team tabs (uploaded from Excel). Visitors can only look up a name through search_tabs().
create table if not exists public.tabs (
  id uuid primary key default gen_random_uuid(),
  team text not null default '',
  name text not null,
  amount numeric(10,2) not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- Security rules (Row Level Security) ----------
alter table public.admins    enable row level security;
alter table public.settings  enable row level security;
alter table public.products  enable row level security;
alter table public.events    enable row level security;
alter table public.polls     enable row level security;
alter table public.responses enable row level security;
alter table public.messages  enable row level security;
alter table public.orders    enable row level security;
alter table public.tabs      enable row level security;

-- Admin list: only admins can see it (manage it in the Table Editor).
create policy admins_read on public.admins for select using (public.is_admin());

-- Public can READ site content; only admins can change it.
create policy settings_read  on public.settings for select using (true);
create policy settings_write on public.settings for all using (public.is_admin()) with check (public.is_admin());

create policy products_read  on public.products for select using (visible or public.is_admin());
create policy products_write on public.products for all using (public.is_admin()) with check (public.is_admin());

create policy events_read  on public.events for select using (true);
create policy events_write on public.events for all using (public.is_admin()) with check (public.is_admin());

create policy polls_read  on public.polls for select using (open or public.is_admin());
create policy polls_write on public.polls for all using (public.is_admin()) with check (public.is_admin());

-- Answers, messages and orders: visitors can only SUBMIT (via the
-- checked functions below or the insert rule); only admins can READ them.
create policy responses_admin on public.responses for all using (public.is_admin()) with check (public.is_admin());

create policy messages_submit on public.messages for insert to anon, authenticated
  with check (kind in ('feedback','contact') and length(message) between 1 and 5000
              and length(name) <= 100 and length(email) <= 200 and length(phone) <= 40);
create policy messages_admin_read   on public.messages for select using (public.is_admin());
create policy messages_admin_delete on public.messages for delete using (public.is_admin());

create policy orders_admin on public.orders for all using (public.is_admin()) with check (public.is_admin());
create policy tabs_admin on public.tabs for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Checked actions for visitors ----------

-- Place an order: checks stock and lowers it in one step, so two people
-- can never buy the last item at the same time.
create or replace function public.place_order(p_items jsonb, p_name text, p_email text, p_phone text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  it jsonb; prod public.products%rowtype; q int; pre boolean; idx int; ostock int;
  lines jsonb := '[]'::jsonb; tot numeric := 0; new_id bigint;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'Please enter your name.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'That cart is too big. Please split it into two orders.'; end if;

  for it in select * from jsonb_array_elements(p_items) loop
    begin q := (it ->> 'qty')::int; exception when others then q := null; end;
    if q is null or q < 1 or q > 50 then raise exception 'Please check the quantities in your cart.'; end if;

    select * into prod from public.products
      where id = (it ->> 'id')::uuid and visible for update;
    if not found then raise exception 'An item in your cart is no longer available.'; end if;

    -- Items whose choices each have a count (e.g. 5 Small, 10 Large) take stock from that choice.
    idx := null; ostock := null;
    if jsonb_array_length(prod.options) > 0 and not exists
       (select 1 from jsonb_array_elements(prod.options) o where jsonb_typeof(o -> 'stock') is distinct from 'number') then
      select (t.ord - 1)::int, (t.o ->> 'stock')::int into idx, ostock
        from jsonb_array_elements(prod.options) with ordinality as t(o, ord)
        where t.o ->> 'label' = coalesce(it ->> 'size', '') limit 1;
      if idx is null then raise exception 'Please pick a % for %.', lower(prod.option_label), prod.name; end if;
      if ostock >= q then
        update public.products set options = jsonb_set(options, array[idx::text, 'stock'], to_jsonb(ostock - q)), stock = greatest(stock - q, 0) where id = prod.id; pre := false;
      elsif prod.allow_preorder and ostock = 0 then
        pre := true;
      elsif ostock = 0 then
        raise exception '% (%) just sold out.', prod.name, it ->> 'size';
      else
        raise exception '% (%) only has % left.', prod.name, it ->> 'size', ostock;
      end if;
    elsif prod.stock >= q then
      update public.products set stock = stock - q where id = prod.id; pre := false;
    elsif prod.allow_preorder and prod.stock = 0 then
      pre := true;
    elsif prod.stock = 0 then
      raise exception '% just sold out.', prod.name;
    else
      raise exception '% only has % left.', prod.name, prod.stock;
    end if;

    lines := lines || jsonb_build_object('id', prod.id, 'name', prod.name,
      'size', left(coalesce(it ->> 'size', ''), 60), 'option_label', prod.option_label, 'qty', q, 'price', prod.price, 'preorder', pre);
    tot := tot + prod.price * q;
  end loop;

  insert into public.orders (name, email, phone, items, total, note)
  values (left(trim(p_name), 100), left(coalesce(p_email, ''), 200), left(coalesce(p_phone, ''), 40),
          lines, tot, left(coalesce(p_note, ''), 1000))
  returning id into new_id;

  return jsonb_build_object('id', new_id, 'total', tot, 'items', lines);
end; $$;

-- Cancel an order and put the items back in stock (admins only).
create or replace function public.cancel_order(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype; l jsonb; prod public.products%rowtype; idx int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into o from public.orders where id = p_id for update;
  if not found or o.status = 'cancelled' then return; end if;
  for l in select * from jsonb_array_elements(o.items) loop
    if not coalesce((l ->> 'preorder')::boolean, false) then
      select * into prod from public.products where id = (l ->> 'id')::uuid for update;
      if found then
        idx := null;
        select (t.ord - 1)::int into idx from jsonb_array_elements(prod.options) with ordinality as t(o, ord)
          where t.o ->> 'label' = coalesce(l ->> 'size', '') and jsonb_typeof(t.o -> 'stock') = 'number' limit 1;
        if idx is not null then
          update public.products set options = jsonb_set(options, array[idx::text, 'stock'],
            to_jsonb((options -> idx ->> 'stock')::int + (l ->> 'qty')::int)) where id = prod.id;
        end if;
        update public.products set stock = stock + (l ->> 'qty')::int where id = prod.id;
      end if;
    end if;
  end loop;
  update public.orders set status = 'cancelled' where id = p_id;
end; $$;

-- Preorder one item (optionally customized). Does not change stock.
create or replace function public.place_preorder(p_id uuid, p_size text, p_qty int, p_name text, p_email text, p_phone text, p_custom text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare prod public.products%rowtype; line jsonb; new_id bigint; tot numeric;
begin
  select * into prod from public.products where id = p_id and visible and allow_preorder;
  if not found then raise exception 'Preorders are closed for this item.'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 50 then raise exception 'Please pick how many you want.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Please enter your name.'; end if;
  if jsonb_array_length(prod.options) > 0 and not exists
     (select 1 from jsonb_array_elements(prod.options) o where o ->> 'label' = coalesce(p_size, '')) then
    raise exception 'Please pick a %.', lower(prod.option_label);
  end if;
  if prod.customizable and coalesce(trim(p_custom), '') = '' then raise exception 'Please tell us how you want it customized.'; end if;
  line := jsonb_build_object('id', prod.id, 'name', prod.name, 'size', left(coalesce(p_size, ''), 60), 'option_label', prod.option_label,
    'qty', p_qty, 'price', prod.price, 'preorder', true, 'custom', case when prod.customizable then left(trim(p_custom), 300) else '' end);
  tot := prod.price * p_qty;
  insert into public.orders (name, email, phone, items, total, note)
  values (left(trim(p_name), 100), left(coalesce(p_email, ''), 200), left(coalesce(p_phone, ''), 40), jsonb_build_array(line), tot,
          left('Preorder' || case when coalesce(trim(p_note), '') <> '' then ': ' || trim(p_note) else '' end, 1000))
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'total', tot, 'items', jsonb_build_array(line));
end; $$;

-- Vote, volunteer sign-up, or event RSVP.
create or replace function public.submit_response(p_type text, p_target uuid, p_choice text, p_name text,
  p_email text, p_phone text, p_headcount int, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare pl public.polls%rowtype; ev public.events%rowtype; cap int; taken int; ok boolean;
begin
  p_choice := left(coalesce(trim(p_choice), ''), 200);
  p_name := left(coalesce(trim(p_name), ''), 100);
  if p_type = 'event' then
    select * into ev from public.events where id = p_target;
    if not found or not ev.rsvp then raise exception 'RSVPs are closed for this event.'; end if;
    if p_name = '' then raise exception 'Please enter your name.'; end if;
  elsif p_type = 'poll' then
    select * into pl from public.polls where id = p_target for update;   -- one sign-up at a time
    if not found or not pl.open then raise exception 'This is closed now.'; end if;
    if pl.kind = 'signup' then
      select (o ->> 'capacity')::int into cap from jsonb_array_elements(pl.options) o where o ->> 'label' = p_choice limit 1;
      if cap is null then raise exception 'Please pick a spot.'; end if;
      if p_name = '' then raise exception 'Please enter your name.'; end if;
      select count(*) into taken from public.responses where target_id = p_target and choice = p_choice;
      if taken >= cap then raise exception 'Sorry, that spot just filled up. Please pick another.'; end if;
    else
      select exists (select 1 from jsonb_array_elements(pl.options) o where o ->> 'label' = p_choice) into ok;
      if not ok and not (pl.allow_other and p_choice ~ '^Other: .+') then raise exception 'Please pick a choice.'; end if;
    end if;
  else
    raise exception 'Unknown form.';
  end if;

  insert into public.responses (target_type, target_id, choice, name, email, phone, headcount, note)
  values (p_type, p_target, p_choice, p_name, left(coalesce(p_email, ''), 200), left(coalesce(p_phone, ''), 40),
          least(greatest(coalesce(p_headcount, 1), 1), 20), left(coalesce(p_note, ''), 1000));
end; $$;

-- Look up a tab by name (at least 3 letters; returns up to 20 matches).
create or replace function public.search_tabs(q text)
returns table (team text, name text, amount numeric) language sql stable security definer set search_path = public as $$
  select t.team, t.name, t.amount from public.tabs t
  where length(trim(q)) >= 3 and t.name ilike '%' || replace(replace(trim(q), '%', ''), '_', '') || '%'
  order by t.name limit 20;
$$;

-- How many spots are filled in a volunteer sign-up (counts only, never names).
create or replace function public.slot_counts(p_poll uuid)
returns table (choice text, n bigint) language sql stable security definer set search_path = public as $$
  select r.choice, count(*) from public.responses r
  join public.polls p on p.id = r.target_id and p.kind = 'signup'
  where r.target_id = p_poll group by r.choice;
$$;

-- Table access (the security rules above still decide what each person can do).
grant usage on schema public to anon, authenticated;
grant select on public.settings, public.products, public.events, public.polls to anon;
grant insert on public.messages to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

grant execute on function public.place_order(jsonb, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_response(text, uuid, text, text, text, text, int, text) to anon, authenticated;
grant execute on function public.slot_counts(uuid) to anon, authenticated;
grant execute on function public.search_tabs(text) to anon, authenticated;
grant execute on function public.place_preorder(uuid, text, int, text, text, text, text, text) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
revoke execute on function public.cancel_order(bigint) from anon;
grant execute on function public.cancel_order(bigint) to authenticated;

-- ---------- Photo storage ----------
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict (id) do nothing;
create policy photos_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_admin());
create policy photos_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and public.is_admin());
create policy photos_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_admin());

-- ---------- Starter content (placeholders you can edit in the admin page) ----------
insert into public.products (name, price, stock, sizes, description, allow_preorder, sort) values
 ('Spartan Pride Tee', 20, 24, 'Red, Navy, White', 'Soft cotton tee with SPARTANS across the front.', false, 0),
 ('Spartan Hoodie', 40, 12, 'S, M, L, XL, 2XL', 'Heavyweight navy hoodie, perfect for cold Friday nights in the stands.', false, 1),
 ('Spartan Beanie', 15, 3, '', 'Red knit beanie with a white Spartan patch. One size.', false, 2),
 ('Spartan Car Decal', 5, 50, '', '5-inch weatherproof Spartan shield decal for your car window.', false, 3),
 ('Spartan Warm-up Jacket', 55, 0, 'S, M, L, XL, 2XL', 'Full-zip team-style jacket. Preorder now.', true, 4);
update public.products set option_label = 'Color' where name = 'Spartan Pride Tee';

insert into public.polls (kind, title, description, options, allow_other, sort) values
 ('poll', 'What should our next fundraiser be?', 'Vote for your favorite. The board reviews the results at the next meeting.',
  '[{"label":"Car wash","capacity":1},{"label":"Restaurant spirit night","capacity":1},{"label":"Spartan fun run","capacity":1},{"label":"Silent auction","capacity":1}]', true, 0),
 ('signup', 'Volunteer Sign-up: Winter Spirit Night', 'Pick a spot that works for you. Thank you for helping!',
  '[{"label":"Concession stand, 5:30-7:00 PM","capacity":4},{"label":"Concession stand, 7:00-8:30 PM","capacity":4},{"label":"Ticket table","capacity":2},{"label":"Setup crew, 4:30 PM","capacity":3},{"label":"Cleanup crew, 8:00 PM","capacity":3}]', false, 1);

insert into public.events (title, starts_on, start_time, end_time, location, description, rsvp) values
 ('Winter Spirit Night & Pep Rally', current_date + 12, '6:00 PM', '8:00 PM', 'Main Gym', 'Wear red and blue! Games, music and a pep rally for our winter teams.', true),
 ('Monthly Booster Meeting', current_date + 23, '7:00 PM', '8:00 PM', 'School Library', 'Plan the spring fundraiser and vote on new equipment requests.', true);
