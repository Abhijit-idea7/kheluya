import { useEffect, useState } from 'react';
import { supabase, BUCKET } from '@/lib/supabase';
import { btnPrimary, btnQuiet, Card, Field, input } from '@/admin/ui';
import { shrinkBoth } from '@/lib/imageShrink';
import { rpc, rs } from '@/admin/shop/rpc';
import { imageUrl, type Spec } from '@/lib/shop';
import { getTypes } from '@/lib/api';
import type { PuzzleType } from '@/lib/types';

type Cat = { id: string; slug: string; name_mr: string; name_en: string; sort_order: number; is_active: boolean };
type Prod = {
  id?: string; slug: string; category_id: string | null; name_mr: string; name_en: string; short_mr: string; short_en: string;
  description_mr: string; description_en: string; price_paise: number; mrp_paise: number | null; hsn: string; gst_rate: number;
  weight_g: number | null; stock: number | null; max_per_order: number; images: string[]; specs: Spec[]; is_active: boolean;
  coming_soon: boolean; sort_order: number; sold?: number;
  is_gift_item: boolean; gift_product_id: string | null; given?: number; gift_name?: string | null; gift_problem?: string | null;
  promo_type_ids?: string[]; promo_line_mr?: string;
};
const BLANK: Prod = {
  slug: '', category_id: null, name_mr: '', name_en: '', short_mr: '', short_en: '', description_mr: '', description_en: '',
  price_paise: 0, mrp_paise: null, hsn: '4901', gst_rate: 0, weight_g: null, stock: null, max_per_order: 10, images: [], specs: [],
  is_active: false, coming_soon: false, sort_order: 100, is_gift_item: false, gift_product_id: null,
};
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Products and categories: the shop's masters. */
export default function AdminShopProducts() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [prods, setProds] = useState<Prod[] | null>(null);
  const [edit, setEdit] = useState<Prod | null>(null);
  const [err, setErr] = useState('');
  const [show, setShow] = useState<'all' | 'gifts'>('all');
  const load = () =>
    rpc<{ categories: Cat[]; products: Prod[] }>('admin_shop_catalog')
      .then((d) => { setCats(d?.categories ?? []); setProds(d?.products ?? []); })
      .catch((e) => setErr(e.message.includes('admin_shop_catalog') ? 'Shop: the database step has not been applied yet.' : e.message));
  useEffect(() => {
    load();
  }, []);

  if (err) return <p className="font-bold text-[#8A1C14]">{err}</p>;
  if (edit) return <ProductEditor p={edit} cats={cats} gifts={(prods ?? []).filter((x) => x.is_gift_item && x.id !== edit.id)} onDone={() => { setEdit(null); load(); }} />;
  const list = (prods ?? []).filter((x) => show === 'all' || x.is_gift_item);
  const problems = (prods ?? []).filter((x) => x.gift_problem);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold mr-auto">Products</h2>
        <select className={`${input} !w-auto !py-1.5`} value={show} onChange={(e) => setShow(e.target.value as 'all' | 'gifts')} aria-label="Show">
          <option value="all">All products</option>
          <option value="gifts">Gifts</option>
        </select>
        <button className={btnPrimary} onClick={() => setEdit({ ...BLANK })}>+ New product</button>
      </div>
      {prods && <OptimiseOld prods={prods} onDone={load} />}
      {problems.map((x) => (
        <p key={x.id} className="rounded-2xl border-2 border-orange bg-orange-soft p-3 font-bold">
          🎁 {x.name_mr}: its free gift “{x.gift_name}” is {x.gift_problem}.{x.gift_problem === 'out of stock' || x.gift_problem === 'coming soon' ? ' Orders go through without the gift until you fix it.' : ''}
        </p>
      ))}
      {!prods ? <p className="animate-pulse">Loading…</p> : prods.length === 0 ? <Card>No products yet. Press “+ New product”.</Card> : (
        <>
        <ul className="grid gap-2 md:hidden">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setEdit({ ...BLANK, ...p })} className="w-full text-left flex gap-3 rounded-2xl border-2 border-ink bg-paper p-2.5 active:bg-orange-soft/50">
                {p.images[0] ? <img src={imageUrl(p.images[0], 'sm')} alt="" loading="lazy" className="w-14 shrink-0 aspect-[3/4] object-contain bg-white rounded-lg border border-line" /> : <span className="block w-14 shrink-0 aspect-[3/4] rounded-lg bg-cream" />}
                <span className="min-w-0 flex-1">
                  <b className="block leading-snug">{p.name_mr}</b>
                  <Tags p={p} />
                  <span className="block text-sm text-ink/60 break-all">/{p.slug}</span>
                  <span className="block mt-0.5 tabular-nums">{rs(p.price_paise)}{p.mrp_paise ? <s className="ml-1 text-ink/50">{rs(p.mrp_paise)}</s> : null} · GST {Number(p.gst_rate)}%</span>
                  <span className="block text-sm">
                    <span className={p.stock !== null && p.stock <= 5 ? 'font-bold text-[#8A1C14]' : ''}>Stock {p.stock ?? '∞'}</span> · Sold {p.sold ?? 0}{p.is_gift_item ? ` · Given free ${p.given ?? 0}` : ''} ·{' '}
                    <b>{p.is_active ? (p.coming_soon ? 'Coming soon' : 'On sale') : 'Hidden'}</b>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="hidden md:block overflow-x-auto rounded-2xl border-2 border-ink bg-paper">
          <table className="w-full text-left text-sm">
            <thead className="bg-cream"><tr>{['', 'Product', 'Category', 'Price', 'GST', 'Stock', 'Sold', 'Shown'].map((h) => <th key={h} className="p-2.5">{h}</th>)}</tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className="border-t border-line cursor-pointer hover:bg-orange-soft/40" onClick={() => setEdit({ ...BLANK, ...p })}>
                  <td className="p-2">{p.images[0] ? <img src={imageUrl(p.images[0], 'sm')} alt="" loading="lazy" className="w-12 aspect-[3/4] object-contain bg-white rounded-lg border border-line" /> : <span className="block w-12 aspect-[3/4] rounded-lg bg-cream" />}</td>
                  <td className="p-2.5 font-bold">{p.name_mr}<br /><span className="font-normal text-ink/60">/{p.slug}</span><Tags p={p} /></td>
                  <td className="p-2.5">{cats.find((c) => c.id === p.category_id)?.name_mr ?? '—'}</td>
                  <td className="p-2.5 tabular-nums">{rs(p.price_paise)}{p.mrp_paise ? <s className="ml-1 text-ink/50">{rs(p.mrp_paise)}</s> : null}</td>
                  <td className="p-2.5">{Number(p.gst_rate)}%</td>
                  <td className={`p-2.5 tabular-nums ${p.stock !== null && p.stock <= 5 ? 'font-bold text-[#8A1C14]' : ''}`}>{p.stock ?? '∞'}</td>
                  <td className="p-2.5 tabular-nums">{p.sold ?? 0}</td>
                  <td className="p-2.5">{p.is_active ? (p.coming_soon ? 'Coming soon' : 'Yes') : 'Hidden'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
      <Categories cats={cats} onChanged={load} />
    </div>
  );
}

/**
 * Upload one picture as two small WebP files (big 1600px for the product page, small 640px for cards).
 * Returns the big file's path; the small one sits next to it as …sm.webp.
 */
async function uploadShrunk(src: Blob, slug: string): Promise<string> {
  const { big, small, ext } = await shrinkBoth(src);
  const base = `shop/${slug}/opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const type = ext === 'webp' ? 'image/webp' : 'image/jpeg';
  const a = await supabase!.storage.from(BUCKET).upload(`${base}.${ext}`, big, { contentType: type, upsert: false, cacheControl: '31536000' });
  if (a.error) throw a.error;
  const b = await supabase!.storage.from(BUCKET).upload(`${base}.sm.${ext}`, small, { contentType: type, upsert: false, cacheControl: '31536000' });
  if (b.error) throw b.error;
  return `${base}.${ext}`;
}

/** One tap: shrink every picture uploaded before shrinking existed, and remove the big originals. */
function OptimiseOld({ prods, onDone }: { prods: Prod[]; onDone: () => void }) {
  const old = prods.flatMap((x) => x.images.filter((src) => !src.includes('/opt-') && !/^https?:/.test(src)).map((src) => ({ x, src })));
  const [state, setState] = useState('');
  if (!old.length) return null;
  const run = async () => {
    let done = 0;
    for (const x of prods) {
      const todo = x.images.filter((src) => !src.includes('/opt-') && !/^https?:/.test(src));
      if (!todo.length) continue;
      const images = [...x.images];
      for (const src of todo) {
        setState(`Shrinking picture ${done + 1} of ${old.length}…`);
        try {
          const res = await fetch(imageUrl(src));
          if (!res.ok) throw new Error(`could not open ${src}`);
          const path = await uploadShrunk(await res.blob(), x.slug);
          images[images.indexOf(src)] = path;
        } catch (e) {
          setState(`Stopped: ${(e as Error).message}`);
          return;
        }
        done += 1;
      }
      await rpc('admin_shop_save_product', { p: { ...x, images } });
      await supabase!.storage.from(BUCKET).remove(todo);   // the big originals are no longer used
    }
    setState(`Done — ${done} picture${done === 1 ? '' : 's'} now load faster.`);
    onDone();
  };
  return (
    <div className="rounded-2xl border-2 border-orange bg-orange-soft p-3 flex flex-wrap items-center gap-3">
      <p className="font-bold mr-auto">{old.length} picture{old.length === 1 ? ' was' : 's were'} uploaded at full size and load slowly on phones.</p>
      {state ? <span className="font-bold">{state}</span> : <button className={btnPrimary} onClick={run}>Make them load faster</button>}
    </div>
  );
}

function Tags({ p }: { p: Prod }) {
  if (!p.is_gift_item && !p.gift_name) return null;
  return (
    <span className="mt-0.5 flex flex-wrap gap-1 font-normal">
      {p.is_gift_item && <span className="rounded-full bg-green-soft border border-green px-2 text-xs font-bold">Gift item</span>}
      {p.gift_name && <span className={`rounded-full px-2 text-xs font-bold border ${p.gift_problem ? 'bg-orange-soft border-orange' : 'bg-cream border-line'}`}>🎁 {p.gift_name}</span>}
    </span>
  );
}

function Categories({ cats, onChanged }: { cats: Cat[]; onChanged: () => void }) {
  const [c, setC] = useState({ name_mr: '', name_en: '', slug: '' });
  const [msg, setMsg] = useState('');
  const save = async (row: Partial<Cat>) => {
    setMsg('');
    try {
      await rpc('admin_shop_save_category', { p: row });
      onChanged();
      setC({ name_mr: '', name_en: '', slug: '' });
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <Card>
      <h2 className="text-xl font-bold">Categories</h2>
      <p className="text-sm text-ink/60">Shown as buttons above the products when there is more than one.</p>
      <ul className="mt-3 grid gap-1.5">
        {cats.map((k) => (
          <li key={k.id} className="flex items-center gap-3">
            <span className="font-bold">{k.name_mr}</span><span className="text-ink/60">{k.name_en} · /{k.slug}</span>
            <button className={`${btnQuiet} !py-0.5 ml-auto`} onClick={() => save({ ...k, is_active: !k.is_active })}>{k.is_active ? 'Hide' : 'Show'}</button>
          </li>
        ))}
      </ul>
      <form className="mt-3 grid gap-2 sm:grid-cols-4 items-end" onSubmit={(e) => { e.preventDefault(); save({ ...c, slug: c.slug || slugify(c.name_en) }); }}>
        <Field label="Name (मराठी)"><input className={input} value={c.name_mr} onChange={(e) => setC({ ...c, name_mr: e.target.value })} required /></Field>
        <Field label="Name (English)"><input className={input} value={c.name_en} onChange={(e) => setC({ ...c, name_en: e.target.value, slug: slugify(e.target.value) })} required /></Field>
        <Field label="Web name"><input className={input} value={c.slug} onChange={(e) => setC({ ...c, slug: slugify(e.target.value) })} /></Field>
        <button className={btnQuiet}>Add category</button>
      </form>
      {msg && <p className="mt-2 font-bold text-[#8A1C14]">{msg}</p>}
    </Card>
  );
}

function ProductEditor({ p: start, cats, gifts, onDone }: { p: Prod; cats: Cat[]; gifts: Prod[]; onDone: () => void }) {
  const [p, setP] = useState<Prod>(start);
  const [price, setPrice] = useState(start.price_paise ? String(start.price_paise / 100) : '');
  const [mrp, setMrp] = useState(start.mrp_paise ? String(start.mrp_paise / 100) : '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Prod>(k: K, v: Prod[K]) => setP({ ...p, [k]: v });
  const [types, setTypes] = useState<PuzzleType[]>([]);
  useEffect(() => {
    getTypes().then(setTypes).catch(() => setTypes([]));
  }, []);
  const promoIds = p.promo_type_ids ?? [];

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (!p.slug) return setMsg('Give the product a web name first (used in the picture folder).');
    setBusy(true);
    const added: string[] = [];
    for (const f of Array.from(files)) {
      try {
        added.push(await uploadShrunk(f, p.slug));
      } catch (e) {
        setMsg(`Upload failed: ${(e as Error).message}`);
      }
    }
    setP((cur) => ({ ...cur, images: [...cur.images, ...added] }));
    setBusy(false);
  };
  const move = (i: number, d: number) => {
    const imgs = [...p.images];
    const j = i + d;
    if (j < 0 || j >= imgs.length) return;
    [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
    set('images', imgs);
  };
  const save = async () => {
    setMsg('');
    const pr = Math.round(Number(price) * 100);
    if (!p.name_mr.trim() || !p.slug) return setMsg('Name (मराठी) and web name are needed.');
    if (!(pr >= 100)) return setMsg('Price must be at least ₹1.');
    setBusy(true);
    try {
      await rpc('admin_shop_save_product', { p: { ...p, price_paise: pr, mrp_paise: mrp ? Math.round(Number(mrp) * 100) : null, specs: p.specs.filter((s) => s.label_mr) } });
      onDone();
    } catch (e) {
      setMsg((e as Error).message.includes('duplicate') ? 'That web name is already used by another product.' : (e as Error).message);
      setBusy(false);
    }
  };
  const gstPart = Number(price) ? (Number(price) - Number(price) * 100 / (100 + Number(p.gst_rate))).toFixed(2) : '0';

  return (
    <div className="grid gap-4 max-w-3xl">
      <div className="flex items-center gap-3">
        <h2 className="text-2xl font-bold mr-auto">{start.id ? `Edit: ${start.name_mr}` : 'New product'}</h2>
        <button className={btnQuiet} onClick={onDone}>Back</button>
      </div>
      <Card className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name (मराठी)"><input className={input} value={p.name_mr} onChange={(e) => set('name_mr', e.target.value)} /></Field>
          <Field label="Name (English)"><input className={input} value={p.name_en} onChange={(e) => setP({ ...p, name_en: e.target.value, slug: start.id ? p.slug : slugify(e.target.value) })} /></Field>
          <Field label="Web name" hint="Used in the address: chalakheluya.com/dukan/…"><input className={input} value={p.slug} onChange={(e) => set('slug', slugify(e.target.value))} /></Field>
          <Field label="Category">
            <select className={input} value={p.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}>
              <option value="">—</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name_mr}</option>)}
            </select>
          </Field>
        </div>
        <Field label="One-line description (मराठी)"><input className={input} maxLength={240} value={p.short_mr} onChange={(e) => set('short_mr', e.target.value)} /></Field>
        <Field label="One-line description (English)"><input className={input} maxLength={240} value={p.short_en} onChange={(e) => set('short_en', e.target.value)} /></Field>
        <Field label="Full description (मराठी)"><textarea className={`${input} min-h-[7rem]`} value={p.description_mr} onChange={(e) => set('description_mr', e.target.value)} /></Field>
        <Field label="Full description (English)"><textarea className={`${input} min-h-[5rem]`} value={p.description_en} onChange={(e) => set('description_en', e.target.value)} /></Field>
      </Card>

      <Card className="grid gap-3">
        <h3 className="font-bold">Price, tax and stock</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Selling price ₹ (incl. GST)"><input className={input} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <Field label="MRP ₹ (keep equal to the selling price; struck out only if higher)"><input className={input} inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value)} /></Field>
          <Field label="GST rate">
            <select className={input} value={String(Number(p.gst_rate))} onChange={(e) => set('gst_rate', Number(e.target.value))}>
              {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
            </select>
          </Field>
          <Field label="HSN code" hint="Printed books 4901 · games and puzzles 9504"><input className={input} value={p.hsn} onChange={(e) => set('hsn', e.target.value)} /></Field>
          <Field label="Stock" hint="Leave empty if you don't want to count"><input className={input} inputMode="numeric" value={p.stock ?? ''} onChange={(e) => set('stock', e.target.value === '' ? null : Number(e.target.value))} /></Field>
          <Field label="Most per order"><input className={input} inputMode="numeric" value={p.max_per_order} onChange={(e) => set('max_per_order', Math.max(1, Number(e.target.value) || 1))} /></Field>
          <Field label="Weight (grams, optional)"><input className={input} inputMode="numeric" value={p.weight_g ?? ''} onChange={(e) => set('weight_g', e.target.value === '' ? null : Number(e.target.value))} /></Field>
          <Field label="Order in the list" hint="Smaller comes first"><input className={input} inputMode="numeric" value={p.sort_order} onChange={(e) => set('sort_order', Number(e.target.value) || 100)} /></Field>
        </div>
        <p className="text-sm text-ink/60">GST included in this price: ₹{gstPart}. Please confirm the HSN and GST rate for each product with your CA.</p>
      </Card>

      <Card className="grid gap-3">
        <h3 className="font-bold">Pictures</h3>
        <div className="flex flex-wrap gap-3">
          {p.images.map((src, i) => (
            <div key={src} className="w-28">
              <img src={imageUrl(src, 'sm')} alt="" className="w-28 aspect-[3/4] object-contain bg-white rounded-xl border border-line" />
              <div className="mt-1 flex gap-1 justify-center text-sm">
                <button className="px-2 border rounded" onClick={() => move(i, -1)} aria-label="Move left">←</button>
                <button className="px-2 border rounded text-[#8A1C14]" onClick={() => set('images', p.images.filter((x) => x !== src))}>Remove</button>
                <button className="px-2 border rounded" onClick={() => move(i, 1)} aria-label="Move right">→</button>
              </div>
            </div>
          ))}
        </div>
        <input type="file" accept="image/*" multiple onChange={(e) => upload(e.target.files)} />
        <p className="text-sm text-ink/60">The first picture is shown in the list. Portrait (3:4) pictures — like a book cover — fit best; other shapes are shown whole.</p>
      </Card>

      <Card className="grid gap-2">
        <h3 className="font-bold">Details table (optional)</h3>
        {p.specs.map((s, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
            <input className={input} placeholder="पाने / आकार…" value={s.label_mr ?? ''} onChange={(e) => set('specs', p.specs.map((x, k) => (k === i ? { ...x, label_mr: e.target.value } : x)))} />
            <input className={input} placeholder="१२० / A4…" value={s.value_mr ?? ''} onChange={(e) => set('specs', p.specs.map((x, k) => (k === i ? { ...x, value_mr: e.target.value } : x)))} />
            <button className={btnQuiet} onClick={() => set('specs', p.specs.filter((_, k) => k !== i))}>Remove</button>
          </div>
        ))}
        <button className={`${btnQuiet} justify-self-start`} onClick={() => set('specs', [...p.specs, { label_mr: '', value_mr: '' }])}>+ Add a detail</button>
      </Card>

      <Card className="grid gap-2">
        <label className="flex items-center gap-3 text-lg"><input type="checkbox" className="h-6 w-6" checked={p.is_active} onChange={(e) => set('is_active', e.target.checked)} />Show in the shop</label>
        <label className="flex items-center gap-3 text-lg"><input type="checkbox" className="h-6 w-6" checked={p.coming_soon} onChange={(e) => setP({ ...p, coming_soon: e.target.checked, is_active: e.target.checked ? true : p.is_active })} />Coming soon (shown in the shop, but cannot be ordered yet)</label>
      </Card>

      <Card className="grid gap-3">
        <h3 className="font-bold text-lg">🎁 Free gift</h3>
        <label className="flex items-start gap-3 text-lg">
          <input type="checkbox" className="h-6 w-6 mt-0.5" checked={p.is_gift_item} onChange={(e) => setP({ ...p, is_gift_item: e.target.checked, gift_product_id: e.target.checked ? null : p.gift_product_id })} />
          <span>Gift item
            <span className="block text-sm text-ink/60">Can be given free with other products. To also sell it on its own, tick “Show in the shop” and give it a real price. Left unticked there, it is only given free.</span>
          </span>
        </label>
        {!p.is_gift_item && (
          <Field label="Free gift with this product" hint="One gift for every copy bought. Only items marked “Gift item” are listed.">
            <select className={input} value={p.gift_product_id ?? ''} onChange={(e) => set('gift_product_id', e.target.value || null)}>
              <option value="">None</option>
              {gifts.map((g) => (
                <option key={g.id} value={g.id}>{g.name_mr}{g.stock !== null ? ` — stock ${g.stock}` : ''}{g.coming_soon ? ' (coming soon)' : ''}</option>
              ))}
            </select>
          </Field>
        )}
        {!p.is_gift_item && gifts.length === 0 && <p className="text-sm text-ink/60">No gift items yet. Add a product and tick “Gift item” first.</p>}
      </Card>

      {!p.is_gift_item && (
        <Card className="grid gap-3">
          <h3 className="font-bold text-lg">📣 Suggest to players</h3>
          <p className="text-sm text-ink/60">
            After a player finishes a puzzle, the finish card shows one quiet line about a product (every finish) — but not for 3 days after they tap “No thanks”,
            not for 3 days after they order, and not on the finish where the reminder strip appears. The puzzle list also shows one small shop card.
          </p>
          <div>
            <p className="font-semibold">Suggest after these puzzle types</p>
            <p className="text-sm text-ink/60 mb-1.5">Tick none to suggest it after any puzzle (when no product is made for that type).</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {types.map((ty) => (
                <label key={ty.id} className="flex items-center gap-3 text-lg">
                  <input
                    type="checkbox"
                    className="h-6 w-6"
                    checked={promoIds.includes(ty.id)}
                    onChange={(e) => set('promo_type_ids', e.target.checked ? [...promoIds, ty.id] : promoIds.filter((x) => x !== ty.id))}
                  />
                  {ty.name_mr} <span className="text-sm text-ink/50">{ty.name_en}</span>
                </label>
              ))}
            </div>
          </div>
          <Field label="Line on the finish card (Marathi, optional)" hint="Leave empty for: आवडलं? हे कागदावरही खेळता येतं — <name>. “🎁 सोबत मोफत भेट” is added when it has a gift.">
            <input className={input} maxLength={160} value={p.promo_line_mr ?? ''} onChange={(e) => set('promo_line_mr', e.target.value)} />
          </Field>
        </Card>
      )}

      {msg && <p className="font-bold text-[#8A1C14]">{msg}</p>}
      <div className="flex gap-3">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save product'}</button>
        <button className={btnQuiet} onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}
