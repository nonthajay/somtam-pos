-- ร้านส้มตำ (โรงอาหาร): ฐานข้อมูลทั้งหมด รันครั้งเดียวใน Supabase > SQL Editor
-- เจ้าของ = บัญชีที่ตั้ง app_metadata.role = 'owner' (ดูท้ายไฟล์) บัญชีอื่นเป็นพนักงาน
-- สูตร (recipes) เจ้าของเท่านั้นที่อ่าน/แก้ได้

create or replace function public.is_owner() returns boolean
language sql stable as $$ select coalesce(auth.jwt()->'app_metadata'->>'role','') = 'owner' $$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ตั้งค่าร้าน (ชื่อร้าน ค่าเช่า ค่าแรง ฯลฯ)
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- วัตถุดิบ: ซื้อเป็นหน่วยซื้อ ใช้เป็นหน่วยใช้ (per_buy = หน่วยใช้ต่อ 1 หน่วยซื้อ)
-- kind 'raw' = ซื้อมา, 'prep' = ทำเอง (น้ำปลาร้าปรุง ข้าวเหนียวนึ่ง) ต้นทุนมาจากสูตรของมัน ÷ batch_yield
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  kind text not null default 'raw' check (kind in ('raw','prep')),
  buy_unit text not null default 'กก.',
  use_unit text not null default 'กรัม',
  per_buy numeric(12,3) not null default 1000 check (per_buy > 0),
  yield_pct numeric(5,2) not null default 100 check (yield_pct > 0 and yield_pct <= 100),
  cost_per_buy numeric(10,2) check (cost_per_buy is null or cost_per_buy >= 0),
  batch_yield numeric(12,3) check (batch_yield is null or batch_yield > 0),
  count_daily boolean not null default false,
  active boolean not null default true,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

-- เมนู (พนักงานเห็นชื่อและราคา)
create table if not exists public.menus (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price integer not null check (price >= 0),
  category text not null default 'ส้มตำ',
  active boolean not null default true,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

-- สูตร (BOM): ของในเมนู หรือของในสูตรย่อย ปริมาณเป็นหน่วยใช้ของวัตถุดิบนั้น
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid references public.menus(id) on delete cascade,
  prep_id uuid references public.items(id) on delete cascade,
  item_id uuid not null references public.items(id),
  qty numeric(12,3) not null check (qty > 0),
  sort integer not null default 0,
  check ((menu_id is null) <> (prep_id is null))
);
create index if not exists recipes_menu_idx on public.recipes(menu_id);
create index if not exists recipes_prep_idx on public.recipes(prep_id);

-- วันขาย
create table if not exists public.days (
  id uuid primary key,
  opened_at timestamptz not null,
  float_baht integer not null default 0,
  closed_at timestamptz,
  counted integer,
  expected integer,
  diff integer,
  updated_at timestamptz not null default now()
);

-- บิล: lines = [{menu_id, name, price, qty}]
create table if not exists public.orders (
  id uuid primary key,
  day_id uuid not null references public.days(id),
  bill_no integer not null,
  created_at timestamptz not null,
  total integer not null,
  pay text not null check (pay in ('cash','scan','free')),
  received integer not null default 0,
  status text not null default 'ok' check (status in ('ok','void')),
  void_reason text,
  lines jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists orders_day_idx on public.orders(day_id);

-- เงินจ่ายจากลิ้นชัก
create table if not exists public.paid_outs (
  id uuid primary key,
  day_id uuid not null references public.days(id),
  amount integer not null check (amount > 0),
  note text not null,
  created_at timestamptz not null
);

-- ของเข้า/ออก/นับ qty_use = ปริมาณเป็นหน่วยใช้ (เอาไว้คำนวณ) qty+unit = ที่พนักงานกรอก
create table if not exists public.stock_moves (
  id uuid primary key,
  day_id uuid references public.days(id),
  created_at timestamptz not null,
  item_id uuid not null references public.items(id),
  kind text not null check (kind in ('in','out','count')),
  qty numeric(12,3) not null,
  unit text not null,
  qty_use numeric(14,3) not null,
  cost_baht numeric(10,2),
  note text
);
create index if not exists stock_item_idx on public.stock_moves(item_id, created_at);

drop trigger if exists days_touch on public.days;
create trigger days_touch before update on public.days for each row execute function public.touch_updated_at();
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();
drop trigger if exists items_touch on public.items;
create trigger items_touch before update on public.items for each row execute function public.touch_updated_at();
drop trigger if exists menus_touch on public.menus;
create trigger menus_touch before update on public.menus for each row execute function public.touch_updated_at();
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

grant usage on schema public to authenticated;
grant select, insert, update on public.settings, public.items, public.menus, public.days, public.orders, public.paid_outs, public.stock_moves to authenticated;
grant select, insert, update, delete on public.recipes to authenticated;

alter table public.settings    enable row level security;
alter table public.items       enable row level security;
alter table public.menus       enable row level security;
alter table public.recipes     enable row level security;
alter table public.days        enable row level security;
alter table public.orders      enable row level security;
alter table public.paid_outs   enable row level security;
alter table public.stock_moves enable row level security;

-- อ่าน: ตั้งค่า วัตถุดิบ เมนู ทุกคนที่ล็อกอิน / แก้: เจ้าของ
do $$ declare t text; begin
  foreach t in array array['settings','items','menus'] loop
    execute format('drop policy if exists "%1$s read" on public.%1$s', t);
    execute format('drop policy if exists "%1$s write" on public.%1$s', t);
    execute format('drop policy if exists "%1$s edit" on public.%1$s', t);
    execute format('create policy "%1$s read" on public.%1$s for select to authenticated using (true)', t);
    execute format('create policy "%1$s write" on public.%1$s for insert to authenticated with check (public.is_owner())', t);
    execute format('create policy "%1$s edit" on public.%1$s for update to authenticated using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
end $$;

-- สูตร: เจ้าของเท่านั้น
drop policy if exists "recipes owner" on public.recipes;
create policy "recipes owner" on public.recipes for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- ข้อมูลขาย: พนักงานเขียนได้ อ่านย้อนหลังได้ 2 วัน เจ้าของอ่านได้ทั้งหมด
drop policy if exists "days read" on public.days;
drop policy if exists "days write" on public.days;
drop policy if exists "days edit" on public.days;
create policy "days read" on public.days for select to authenticated using (public.is_owner() or opened_at > now() - interval '2 days');
create policy "days write" on public.days for insert to authenticated with check (true);
create policy "days edit" on public.days for update to authenticated using (public.is_owner() or opened_at > now() - interval '2 days') with check (true);

drop policy if exists "orders read" on public.orders;
drop policy if exists "orders write" on public.orders;
drop policy if exists "orders edit" on public.orders;
create policy "orders read" on public.orders for select to authenticated using (public.is_owner() or created_at > now() - interval '2 days');
create policy "orders write" on public.orders for insert to authenticated with check (true);
create policy "orders edit" on public.orders for update to authenticated using (public.is_owner() or created_at > now() - interval '2 days') with check (true);

drop policy if exists "paid_outs read" on public.paid_outs;
drop policy if exists "paid_outs write" on public.paid_outs;
create policy "paid_outs read" on public.paid_outs for select to authenticated using (public.is_owner() or created_at > now() - interval '2 days');
create policy "paid_outs write" on public.paid_outs for insert to authenticated with check (true);

drop policy if exists "stock_moves read" on public.stock_moves;
drop policy if exists "stock_moves write" on public.stock_moves;
create policy "stock_moves read" on public.stock_moves for select to authenticated using (public.is_owner() or created_at > now() - interval '2 days');
create policy "stock_moves write" on public.stock_moves for insert to authenticated with check (true);

do $$ begin
  begin alter publication supabase_realtime add table public.orders; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.days; exception when duplicate_object then null; end;
end $$;

insert into public.settings (id, data) values (1, '{"shop":"ร้านส้มตำ","rentMonth":0,"wageDay":0,"floatDefault":500,"payOuts":["น้ำแข็ง","ผักเพิ่ม","ถุง/กล่อง"]}')
on conflict (id) do nothing;

-- หลังสร้างบัญชีใน Authentication > Users แล้ว ตั้งบัญชีเจ้าของ (แก้อีเมลให้ตรง):
-- update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"owner"}'::jsonb where email = 'อีเมลเจ้าของ';

-- เพิ่มภายหลัง: เทียบเงินเข้าบัญชี และป้ายข้อมูลทดลอง
alter table public.days add column if not exists bank_in integer;
alter table public.days add column if not exists demo boolean not null default false;
alter table public.orders add column if not exists demo boolean not null default false;
alter table public.paid_outs add column if not exists demo boolean not null default false;
alter table public.stock_moves add column if not exists demo boolean not null default false;
