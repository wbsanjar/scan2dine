-- Run this in Supabase SQL Editor. Keep the service-role key server-side only.
create extension if not exists pgcrypto;
create table if not exists restaurants (
 id uuid primary key default gen_random_uuid(), name text not null, latitude double precision, longitude double precision,
 geofence_radius_m integer not null default 100, created_at timestamptz not null default now()
);
create table if not exists restaurant_tables (
 id uuid primary key default gen_random_uuid(), table_number integer not null unique check(table_number > 0),
 qr_token text not null, status text not null default 'available' check(status in ('available','occupied','disabled')),
 created_at timestamptz not null default now()
);
create table if not exists menu_items (
 id text primary key, name text not null, category text not null, price numeric(10,2) not null check(price >= 0),
 description text, image_url text, is_veg boolean not null default true, is_available boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists orders (
 id uuid primary key default gen_random_uuid(), table_number integer not null references restaurant_tables(table_number),
 customer_name text not null, phone text not null, subtotal numeric(10,2) not null, tax numeric(10,2) not null,
 total numeric(10,2) not null, payment_method text not null check(payment_method in ('counter','online')),
 payment_status text not null default 'pending', status text not null default 'received'
 check(status in ('received','preparing','ready','served','cancelled')), created_at timestamptz not null default now()
);
create table if not exists order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references orders(id) on delete cascade,
 menu_item_id text references menu_items(id), item_name text not null, quantity integer not null check(quantity > 0),
 unit_price numeric(10,2) not null check(unit_price >= 0)
);
create table if not exists payments (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references orders(id) on delete cascade,
 provider text not null default 'razorpay', provider_order_id text, provider_payment_id text,
 amount numeric(10,2) not null, status text not null default 'created', created_at timestamptz not null default now()
);
create index if not exists orders_created_at_idx on orders(created_at desc);
create index if not exists orders_status_idx on orders(status);
create index if not exists order_items_order_id_idx on order_items(order_id);
-- Demo menu seed. Update prices and descriptions before real use.
insert into menu_items(id,name,category,price,description,image_url,is_veg,is_available) values
('m1','Paneer Tikka Pizza','Pizza',249,'Smoky paneer, mozzarella, capsicum and house sauce.','/images/paneer-tikka-pizza.jpg',true,true),
('m2','Classic Margherita','Pizza',199,'Fresh basil, mozzarella and rich tomato sauce.','/images/margherita-pizza.jpg',true,true),
('m3','Crispy Veg Burger','Burgers',149,'Golden vegetable patty, lettuce and signature sauce.','/images/veg-burger.jpg',true,true),
('m4','Chicken Peri Peri Burger','Burgers',189,'Grilled chicken, peri peri mayo and crunchy lettuce.','/images/chicken-burger.jpg',false,true),
('m5','Masala French Fries','Sides',99,'Crispy fries tossed in our house masala.','/images/french-fries.jpg',true,true),
('m6','Cold Coffee','Drinks',119,'Creamy cold coffee topped with a light coffee foam.','/images/cold-coffee.jpg',true,true),
('m7','Chocolate Brownie','Desserts',129,'Warm chocolate brownie with a fudgy centre.','/images/brownie.jpg',true,true),
('m8','Fresh Lime Soda','Drinks',79,'Fresh lime, soda and a hint of mint.','/images/lime-soda.jpg',true,true)
on conflict(id) do nothing;
-- Enable RLS. These tables should be accessed through the Express server using service-role credentials.
alter table restaurants enable row level security;
alter table restaurant_tables enable row level security;
alter table menu_items enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
