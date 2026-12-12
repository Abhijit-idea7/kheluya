-- Gift details in the shop catalogue now include all the gift's pictures (for the swipeable gift pop-up)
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
                   'image', g.images[1], 'images', g.images, 'price_paise', g.price_paise,
                   'sold_separately', g.is_active and not g.coming_soon)
                 from public.shop_products g
                 where g.id = p.gift_product_id and g.is_gift_item and not g.coming_soon and (g.stock is null or g.stock > 0))
      ) order by p.is_gift_item, p.sort_order, p.created_at desc) from public.shop_products p where p.is_active), '[]'::jsonb)
  );
$$;
