-- Gentle shop promotion to puzzle players (13 Dec 2026)
-- 1. After finishing a puzzle, the finish card can carry one quiet line about a product (the site decides
--    when: at most once every 3 days per phone, never after a "no thanks", not right after a purchase).
--    Each product can say after which puzzle types it should be suggested, and its own one-line text.
-- 2. A small "from the shop" card on the puzzle list page.
-- 3. Tracking: shop visits remember where they came from (site_events.ref: fin = finish card, lib = puzzle
--    list), and orders remember it too (shop_orders.source). Stats → Shop shows visits and orders per place.

alter table public.shop_products add column if not exists promo_type_ids uuid[] not null default '{}';
alter table public.shop_products add column if not exists promo_line_mr text not null default '';
alter table public.site_events add column if not exists ref text check (ref is null or length(ref) <= 12);
alter table public.shop_orders add column if not exists source text check (source is null or length(source) <= 12);
create index if not exists site_events_ref_idx on public.site_events (ref) where ref is not null;

create or replace function public.shop_catalog()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name_mr', c.name_mr, 'name_en', c.name_en) order by c.sort_order, c.name_mr)
                            from public.shop_categories c where c.is_active), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'slug', p.slug, 'category_id', p.category_id, 'name_mr', p.name_mr, 'name_en', p.name_en,
        'short_mr', p.short_mr, 'short_en', p.short_en, 'description_mr', p.description_mr, 'description_en', p.description_en,
        'price_paise', p.price_paise, 'mrp_paise', p.mrp_paise, 'images', p.images, 'specs', p.specs,
        'max_per_order', p.max_per_order, 'coming_soon', p.coming_soon,
        'in_stock', (p.stock is null or p.stock > 0), 'few_left', (p.stock is not null and p.stock between 1 and 5),
        'is_gift_item', p.is_gift_item, 'promo_type_ids', p.promo_type_ids, 'promo_line_mr', p.promo_line_mr,
        'gift', (select jsonb_build_object('id', g.id, 'slug', g.slug, 'name_mr', g.name_mr, 'name_en', g.name_en,
                   'short_mr', g.short_mr, 'short_en', g.short_en, 'description_mr', g.description_mr, 'description_en', g.description_en,
                   'image', g.images[1], 'images', g.images, 'price_paise', g.price_paise,
                   'sold_separately', g.is_active and not g.coming_soon)
                 from public.shop_products g
                 where g.id = p.gift_product_id and g.is_gift_item and not g.coming_soon and (g.stock is null or g.stock > 0))
      ) order by p.is_gift_item, p.sort_order, p.created_at desc) from public.shop_products p where p.is_active), '[]'::jsonb)
  );
$$;

create or replace function public.shop_place_order(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_phone text := public.shop_clean_phone(p #>> '{customer,phone}');
  v_name text := btrim(coalesce(p #>> '{customer,name}', ''));
  v_email text := btrim(coalesce(p #>> '{customer,email}', ''));
  v_pay text := coalesce(p ->> 'payment', '');
  v_state text := btrim(coalesce(p #>> '{address,state}', ''));
  v_pin text := regexp_replace(coalesce(p #>> '{address,pincode}', ''), '[^0-9]', '', 'g');
  v_line1 text := btrim(coalesce(p #>> '{address,line1}', ''));
  v_city text := btrim(coalesce(p #>> '{address,city}', ''));
  v_seller_state text := btrim(coalesce(public.shop_setting('seller_state') #>> '{}', ''));
  v_intra boolean;
  v_customer uuid;
  v_order public.shop_orders;
  it jsonb;
  pr public.shop_products;
  v_qty int;
  v_line int; v_taxable int; v_tax int;
  v_sub int := 0; v_tax_total int := 0; v_taxable_total int := 0; v_cgst int := 0; v_sgst int := 0;
  v_cod_max int;
  v_count int := 0;
  g record;
  v_give int;
  v_short text := '';
begin
  perform public.shop_expire_unpaid();
  if coalesce(public.shop_setting('shop_selling') = 'true'::jsonb, false) is not true then raise exception 'SHOP_CLOSED'; end if;
  if length(v_name) < 2 then raise exception 'BAD_NAME'; end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'BAD_PHONE'; end if;
  if length(v_line1) < 3 or length(v_city) < 2 or length(v_state) < 2 then raise exception 'BAD_ADDRESS'; end if;
  if v_pin !~ '^[1-9][0-9]{5}$' then raise exception 'BAD_PINCODE'; end if;
  if v_pay not in ('razorpay', 'cod', 'upi') then raise exception 'BAD_PAYMENT'; end if;
  if v_pay = 'upi' and (coalesce(public.shop_setting('upi_direct') = 'true'::jsonb, false) is not true
                        or coalesce(public.shop_setting('upi_id') #>> '{}', '') !~ '^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.]{2,}$') then raise exception 'UPI_OFF'; end if;
  if v_pay = 'cod' and coalesce(public.shop_setting('cash_on_delivery') = 'true'::jsonb, false) is not true then raise exception 'COD_OFF'; end if;
  if v_pay = 'razorpay' and coalesce(public.shop_setting('razorpay_key_id') #>> '{}', '') = '' then raise exception 'ONLINE_OFF'; end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then raise exception 'EMPTY_CART'; end if;
  if jsonb_array_length(p -> 'items') > 20 then raise exception 'TOO_MANY_ITEMS'; end if;
  v_intra := v_seller_state <> '' and lower(v_seller_state) = lower(v_state);

  -- customer: one per phone number, details refreshed with each order
  insert into public.shop_customers (phone, name, email, last_address, player_id)
  values (v_phone, v_name, v_email, p -> 'address', nullif(p ->> 'player_id', '')::uuid)
  on conflict (phone) do update set name = excluded.name, email = coalesce(nullif(excluded.email, ''), public.shop_customers.email),
    last_address = excluded.last_address, player_id = coalesce(excluded.player_id, public.shop_customers.player_id), updated_at = now()
  returning id into v_customer;

  insert into public.shop_orders (customer_id, status, payment_method, payment_status, subtotal_paise, total_paise, taxable_paise,
    ship_name, ship_phone, ship_line1, ship_line2, ship_landmark, ship_city, ship_state, ship_pincode, customer_note, source)
  values (v_customer, case when v_pay = 'cod' then 'placed' else 'pending_payment' end, v_pay,
    case when v_pay = 'cod' then 'cod_pending' else 'unpaid' end, 0, 0, 0,
    v_name, v_phone, v_line1, btrim(coalesce(p #>> '{address,line2}', '')), btrim(coalesce(p #>> '{address,landmark}', '')),
    v_city, v_state, v_pin, left(btrim(coalesce(p ->> 'note', '')), 500),
    case when p ->> 'source' in ('fin', 'lib') then p ->> 'source' end)
  returning * into v_order;

  for it in select * from jsonb_array_elements(p -> 'items') loop
    v_qty := coalesce((it ->> 'qty')::int, 0);
    select * into pr from public.shop_products where id = (it ->> 'product_id')::uuid and is_active and not coming_soon;
    if not found then raise exception 'PRODUCT_UNAVAILABLE'; end if;
    if v_qty < 1 or v_qty > pr.max_per_order then raise exception 'BAD_QTY:%', pr.name_mr; end if;
    if pr.stock is not null then
      update public.shop_products set stock = stock - v_qty, updated_at = now() where id = pr.id and stock >= v_qty;
      if not found then raise exception 'OUT_OF_STOCK:%', pr.name_mr; end if;
    end if;
    v_line := pr.price_paise * v_qty;
    v_taxable := round(v_line * 100.0 / (100 + pr.gst_rate));
    v_tax := v_line - v_taxable;
    insert into public.shop_order_items (order_id, product_id, name_mr, name_en, hsn, gst_rate, qty, unit_price_paise, line_total_paise, taxable_paise, tax_paise)
    values (v_order.id, pr.id, pr.name_mr, pr.name_en, pr.hsn, pr.gst_rate, v_qty, pr.price_paise, v_line, v_taxable, v_tax);
    v_sub := v_sub + v_line; v_taxable_total := v_taxable_total + v_taxable; v_tax_total := v_tax_total + v_tax;
    v_count := v_count + 1;
  end loop;

  -- Free gifts: one gift per copy bought, for each product that has a gift (₹0 lines).
  -- A gift that has run out is left out (or given as far as stock goes) and noted for the owner; the order is never blocked.
  for g in
    select gp.id, gp.name_mr, gp.name_en, gp.hsn, gp.gst_rate, gp.stock, gp.coming_soon, gp.is_gift_item,
           least(100, sum(i.qty))::int as need
    from public.shop_order_items i
    join public.shop_products pp on pp.id = i.product_id
    join public.shop_products gp on gp.id = pp.gift_product_id
    where i.order_id = v_order.id and not i.is_free_gift and not pp.is_gift_item
    group by gp.id
  loop
    if not g.is_gift_item or g.coming_soon then
      v_give := 0;
    elsif g.stock is null then
      v_give := g.need;
    else
      v_give := greatest(0, least(g.need, g.stock));
      if v_give > 0 then update public.shop_products set stock = stock - v_give, updated_at = now() where id = g.id; end if;
    end if;
    if v_give > 0 then
      insert into public.shop_order_items (order_id, product_id, name_mr, name_en, hsn, gst_rate, qty, unit_price_paise, line_total_paise, taxable_paise, tax_paise, is_free_gift)
      values (v_order.id, g.id, g.name_mr, g.name_en, g.hsn, g.gst_rate, v_give, 0, 0, 0, 0, true);
    end if;
    if v_give < g.need then
      v_short := v_short || case when v_short = '' then '' else ', ' end || g.name_mr || ' (' || (g.need - v_give) || ')';
    end if;
  end loop;

  if v_intra then v_cgst := v_tax_total / 2; v_sgst := v_tax_total - v_cgst; end if;
  v_cod_max := coalesce((public.shop_setting('cod_max_rupees') #>> '{}')::int, 2000) * 100;
  if v_pay = 'cod' and v_sub > v_cod_max then raise exception 'COD_LIMIT'; end if;

  update public.shop_orders set subtotal_paise = v_sub, total_paise = v_sub, taxable_paise = v_taxable_total,
    cgst_paise = v_cgst, sgst_paise = v_sgst, igst_paise = case when v_intra then 0 else v_tax_total end
  where id = v_order.id;
  insert into public.shop_order_events (order_id, status, note)
  values (v_order.id, case when v_pay = 'cod' then 'placed' else 'pending_payment' end,
          case when v_pay = 'cod' then 'ऑर्डर मिळाली (कॅश ऑन डिलिव्हरी)' when v_pay = 'upi' then 'UPI पेमेंटची वाट' else 'पेमेंटची वाट' end);
  if v_short <> '' then
    insert into public.shop_order_events (order_id, status, note)
    values (v_order.id, case when v_pay = 'cod' then 'placed' else 'pending_payment' end, 'मोफत भेट दिली नाही — स्टॉक संपला: ' || v_short);
  end if;

  return jsonb_build_object('order_no', v_order.order_no, 'access_key', v_order.access_key, 'total_paise', v_sub,
    'status', case when v_pay = 'cod' then 'placed' else 'pending_payment' end, 'payment', v_pay);
end $$;

create or replace function public.admin_shop_save_product(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  insert into public.shop_products (id, slug, category_id, name_mr, name_en, short_mr, short_en, description_mr, description_en,
    price_paise, mrp_paise, hsn, gst_rate, weight_g, stock, max_per_order, images, specs, is_active, coming_soon, sort_order,
    is_gift_item, gift_product_id, promo_type_ids, promo_line_mr)
  values (coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid()), p ->> 'slug', nullif(p ->> 'category_id', '')::uuid,
    p ->> 'name_mr', coalesce(p ->> 'name_en', ''), coalesce(p ->> 'short_mr', ''), coalesce(p ->> 'short_en', ''),
    coalesce(p ->> 'description_mr', ''), coalesce(p ->> 'description_en', ''),
    (p ->> 'price_paise')::int, nullif(p ->> 'mrp_paise', '')::int, coalesce(p ->> 'hsn', ''), coalesce((p ->> 'gst_rate')::numeric, 0),
    nullif(p ->> 'weight_g', '')::int, nullif(p ->> 'stock', '')::int, coalesce((p ->> 'max_per_order')::int, 10),
    coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'images', '[]'::jsonb)) x), '{}'),
    coalesce(p -> 'specs', '[]'::jsonb), coalesce((p ->> 'is_active')::boolean, false), coalesce((p ->> 'coming_soon')::boolean, false),
    coalesce((p ->> 'sort_order')::int, 100),
    coalesce((p ->> 'is_gift_item')::boolean, false),
    case when coalesce((p ->> 'is_gift_item')::boolean, false) then null else nullif(p ->> 'gift_product_id', '')::uuid end,
    coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(coalesce(p -> 'promo_type_ids', '[]'::jsonb)) x), '{}'),
    left(btrim(coalesce(p ->> 'promo_line_mr', '')), 160))
  on conflict (id) do update set slug = excluded.slug, category_id = excluded.category_id, name_mr = excluded.name_mr, name_en = excluded.name_en,
    short_mr = excluded.short_mr, short_en = excluded.short_en, description_mr = excluded.description_mr, description_en = excluded.description_en,
    price_paise = excluded.price_paise, mrp_paise = excluded.mrp_paise, hsn = excluded.hsn, gst_rate = excluded.gst_rate,
    weight_g = excluded.weight_g, stock = excluded.stock, max_per_order = excluded.max_per_order, images = excluded.images,
    specs = excluded.specs, is_active = excluded.is_active, coming_soon = excluded.coming_soon, sort_order = excluded.sort_order,
    is_gift_item = excluded.is_gift_item, gift_product_id = excluded.gift_product_id,
    promo_type_ids = excluded.promo_type_ids, promo_line_mr = excluded.promo_line_mr, updated_at = now()
  returning id into v_id;
  return v_id;
end $$;

-- Stats → Shop: visits and orders from each place a player can come from
create or replace function public.admin_shop_promo_stats(p_from date, p_to date)
returns table (source text, visitors bigint, orders bigint, paid_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare t0 timestamptz := p_from::timestamp at time zone 'Asia/Kolkata';
        t1 timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  with v as (
    select coalesce(e.ref, 'other') as src, count(distinct e.player_id) as n
    from public.site_events e where e.event = 'shop_view' and e.created_at >= t0 and e.created_at < t1 group by 1
  ), o as (
    select coalesce(s.source, 'other') as src, count(*) as n,
      coalesce(sum(s.total_paise) filter (where s.payment_status in ('paid', 'cod_pending', 'cod_collected')), 0) as money
    from public.shop_orders s where s.created_at >= t0 and s.created_at < t1 and s.status <> 'cancelled' group by 1
  )
  select x.src, coalesce(v.n, 0)::bigint, coalesce(o.n, 0)::bigint, coalesce(o.money, 0)::bigint
  from (select src from v union select src from o) x
  left join v using (src) left join o using (src)
  order by 2 desc;
end $$;
grant execute on function public.admin_shop_promo_stats(date, date) to authenticated;
