-- Free gift with every product (12 Dec 2026) — spec: claude/pricing-and-free-gift-spec.md
-- * Gift items are ordinary products with is_gift_item = true. They can also be sold on their own
--   (tick "Show in the shop" and give a real price); bought that way they are normal paid lines.
-- * Each other product may point to one gift item (gift_product_id).
-- * When an order is placed, one free gift per copy bought is added as a ₹0 line (is_free_gift).
--   Out of stock / "Coming soon" gifts are left out without blocking the order, and noted on the order.
-- * Gift stock is taken off when the order is placed and given back on cancel / expiry, like paid items.
-- * Setting invoice_show_gift (default on): show the ₹0 gift line on the GST invoice (check with the CA).
-- Note: "Show in the shop" on a gift item only decides whether it is sold separately; a gift that is not
-- shown in the shop is still given free.

alter table public.shop_products add column if not exists is_gift_item boolean not null default false;
alter table public.shop_products add column if not exists gift_product_id uuid references public.shop_products(id) on delete set null;
alter table public.shop_order_items add column if not exists is_free_gift boolean not null default false;

-- gift links must point to a gift item; a gift item has no gift of its own; unticking "Gift item" removes the links to it
create or replace function public.shop_products_gift_check()
returns trigger language plpgsql as $$
begin
  if new.is_gift_item then new.gift_product_id := null; end if;
  if new.gift_product_id is not null then
    if new.gift_product_id = new.id or not exists (select 1 from public.shop_products g where g.id = new.gift_product_id and g.is_gift_item) then
      raise exception 'The free gift must be a product marked "Gift item".';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists shop_products_gift_check on public.shop_products;
create trigger shop_products_gift_check before insert or update on public.shop_products
for each row execute function public.shop_products_gift_check();

create or replace function public.shop_products_gift_unlink()
returns trigger language plpgsql as $$
begin
  if old.is_gift_item and not new.is_gift_item then
    update public.shop_products set gift_product_id = null where gift_product_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists shop_products_gift_unlink on public.shop_products;
create trigger shop_products_gift_unlink after update of is_gift_item on public.shop_products
for each row execute function public.shop_products_gift_unlink();

insert into public.site_settings (key, value) values ('invoice_show_gift', 'true') on conflict (key) do nothing;

-- Shop catalogue: each product says whether it is a gift item, and carries its gift (even if the gift is not sold separately)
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
        'is_gift_item', p.is_gift_item,
        'gift', (select jsonb_build_object('id', g.id, 'slug', g.slug, 'name_mr', g.name_mr, 'name_en', g.name_en,
                   'short_mr', g.short_mr, 'short_en', g.short_en, 'description_mr', g.description_mr, 'description_en', g.description_en,
                   'image', g.images[1], 'price_paise', g.price_paise,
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
    ship_name, ship_phone, ship_line1, ship_line2, ship_landmark, ship_city, ship_state, ship_pincode, customer_note)
  values (v_customer, case when v_pay = 'cod' then 'placed' else 'pending_payment' end, v_pay,
    case when v_pay = 'cod' then 'cod_pending' else 'unpaid' end, 0, 0, 0,
    v_name, v_phone, v_line1, btrim(coalesce(p #>> '{address,line2}', '')), btrim(coalesce(p #>> '{address,landmark}', '')),
    v_city, v_state, v_pin, left(btrim(coalesce(p ->> 'note', '')), 500))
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
    is_gift_item, gift_product_id)
  values (coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid()), p ->> 'slug', nullif(p ->> 'category_id', '')::uuid,
    p ->> 'name_mr', coalesce(p ->> 'name_en', ''), coalesce(p ->> 'short_mr', ''), coalesce(p ->> 'short_en', ''),
    coalesce(p ->> 'description_mr', ''), coalesce(p ->> 'description_en', ''),
    (p ->> 'price_paise')::int, nullif(p ->> 'mrp_paise', '')::int, coalesce(p ->> 'hsn', ''), coalesce((p ->> 'gst_rate')::numeric, 0),
    nullif(p ->> 'weight_g', '')::int, nullif(p ->> 'stock', '')::int, coalesce((p ->> 'max_per_order')::int, 10),
    coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'images', '[]'::jsonb)) x), '{}'),
    coalesce(p -> 'specs', '[]'::jsonb), coalesce((p ->> 'is_active')::boolean, false), coalesce((p ->> 'coming_soon')::boolean, false),
    coalesce((p ->> 'sort_order')::int, 100),
    coalesce((p ->> 'is_gift_item')::boolean, false),
    case when coalesce((p ->> 'is_gift_item')::boolean, false) then null else nullif(p ->> 'gift_product_id', '')::uuid end)
  on conflict (id) do update set slug = excluded.slug, category_id = excluded.category_id, name_mr = excluded.name_mr, name_en = excluded.name_en,
    short_mr = excluded.short_mr, short_en = excluded.short_en, description_mr = excluded.description_mr, description_en = excluded.description_en,
    price_paise = excluded.price_paise, mrp_paise = excluded.mrp_paise, hsn = excluded.hsn, gst_rate = excluded.gst_rate,
    weight_g = excluded.weight_g, stock = excluded.stock, max_per_order = excluded.max_per_order, images = excluded.images,
    specs = excluded.specs, is_active = excluded.is_active, coming_soon = excluded.coming_soon, sort_order = excluded.sort_order,
    is_gift_item = excluded.is_gift_item, gift_product_id = excluded.gift_product_id, updated_at = now()
  returning id into v_id;
  return v_id;
end $$;

-- Admin catalogue: gift fields come with to_jsonb(p); add the gift's name and whether it can be given right now
create or replace function public.admin_shop_catalog()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order, c.name_mr) from public.shop_categories c), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object(
        'sold', (select coalesce(sum(i.qty), 0) from public.shop_order_items i join public.shop_orders o on o.id = i.order_id
                 where i.product_id = p.id and not i.is_free_gift and o.status not in ('cancelled', 'pending_payment')),
        'given', (select coalesce(sum(i.qty), 0) from public.shop_order_items i join public.shop_orders o on o.id = i.order_id
                 where i.product_id = p.id and i.is_free_gift and o.status not in ('cancelled', 'pending_payment')),
        'gift_name', (select g.name_mr from public.shop_products g where g.id = p.gift_product_id),
        'gift_problem', (select case when g.coming_soon then 'coming soon' when g.stock is not null and g.stock <= 0 then 'out of stock'
                                     when g.stock is not null and g.stock <= 5 then 'only ' || g.stock || ' left' end
                         from public.shop_products g where g.id = p.gift_product_id))
      order by p.is_gift_item, p.sort_order, p.created_at desc) from public.shop_products p), '[]'::jsonb));
end $$;

-- Order view (customer page, admin, invoice): order lines say which are free gifts; gifts listed last
create or replace function public.shop_get_order(p_order_no text, p_key text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o public.shop_orders;
begin
  select * into o from public.shop_orders where order_no = upper(btrim(p_order_no));
  if not found then return null; end if;
  if not (p_key = o.access_key or public.shop_clean_phone(p_key) = o.ship_phone
          or public.shop_clean_phone(p_key) = (select phone from public.shop_customers where id = o.customer_id)) then
    return null;
  end if;
  return jsonb_build_object(
    'order_no', o.order_no, 'access_key', o.access_key, 'status', o.status, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'subtotal_paise', o.subtotal_paise, 'shipping_paise', o.shipping_paise,
    'total_paise', o.total_paise, 'taxable_paise', o.taxable_paise, 'cgst_paise', o.cgst_paise, 'sgst_paise', o.sgst_paise,
    'igst_paise', o.igst_paise, 'created_at', o.created_at, 'paid_at', o.paid_at, 'shipped_at', o.shipped_at, 'delivered_at', o.delivered_at,
    'ship', jsonb_build_object('name', o.ship_name, 'phone', o.ship_phone, 'line1', o.ship_line1, 'line2', o.ship_line2,
      'landmark', o.ship_landmark, 'city', o.ship_city, 'state', o.ship_state, 'pincode', o.ship_pincode),
    'courier', o.courier, 'tracking_no', o.tracking_no, 'tracking_url', o.tracking_url,
    'invoice_no', o.invoice_no, 'invoice_date', o.invoice_date, 'seller', o.seller_snapshot, 'cancel_reason', o.cancel_reason,
    'razorpay_payment_id', o.razorpay_payment_id, 'upi_ref', o.upi_ref, 'upi_submitted_at', o.upi_submitted_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object('name_mr', i.name_mr, 'name_en', i.name_en, 'hsn', i.hsn, 'gst_rate', i.gst_rate,
        'qty', i.qty, 'unit_price_paise', i.unit_price_paise, 'line_total_paise', i.line_total_paise, 'taxable_paise', i.taxable_paise,
        'tax_paise', i.tax_paise, 'is_free_gift', i.is_free_gift, 'product_id', i.product_id) order by i.is_free_gift, i.id) from public.shop_order_items i where i.order_id = o.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at) order by e.created_at)
        from public.shop_order_events e where e.order_id = o.id), '[]'::jsonb)
  );
end $$;
