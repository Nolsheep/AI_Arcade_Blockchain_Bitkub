-- รันใน Supabase → SQL Editor (ครั้งเดียว)
create table if not exists public.kv (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
-- เปิด RLS และไม่ใส่ policy = คนทั่วไป (anon key) อ่าน/เขียนไม่ได้ เซิร์ฟเวอร์ใช้ service key ซึ่งข้าม RLS
alter table public.kv enable row level security;

-- โปรเจกต์ Supabase ใหม่ไม่ให้สิทธิ์ตารางที่สร้างเองอัตโนมัติ: ให้เฉพาะ service_role (ฝั่งเซิร์ฟเวอร์)
grant usage on schema public to service_role;
grant all on public.kv to service_role;
