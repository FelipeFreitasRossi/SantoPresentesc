import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Icon } from "../components/Icon";
import { ImageUploader } from "../components/ImageUploader";
import { Button, Card, ErrorBox, Field, Loading, PageHead, Select, Switch, TextArea } from "../components/ui";
import { api } from "../lib/api";
import { useFeedback } from "../lib/feedback";
import { centsToInput, money, num, parseMoney, slugify } from "../lib/format";
import { Link, navigate } from "../lib/router";
import type { Category, ProductInput, SizeStock } from "../lib/types";

const SIZE_ORDER = ["PP", "P", "M", "G", "GG", "XG", "XGG"];
const sortSizes = (list: SizeStock[]) =>
  [...list].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a.size);
    const ib = SIZE_ORDER.indexOf(b.size);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.size.localeCompare(b.size);
  });

export default function ProductEdit({ id }: { id: string }) {
  const isNew = id === "novo";
  const { toast, confirm } = useFeedback();
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [promo, setPromo] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [sizes, setSizes] = useState<SizeStock[]>([]);
  const [customSize, setCustomSize] = useState("");
  const [stock, setStock] = useState("0");
  const [weight, setWeight] = useState("300");
  const [pointsPrice, setPointsPrice] = useState("");
  const [featured, setFeatured] = useState(false);
  const [active, setActive] = useState(true);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    api.categories().then((c) => {
      setCategories(c);
      if (isNew && c[0]) setCategory((cur) => cur || c[0].slug);
    }).catch(() => {});
    if (isNew) return;
    api
      .product(id)
      .then((p) => {
        setName(p.name);
        setSlug(p.slug);
        setSlugTouched(true);
        setDescription(p.description ?? "");
        setCategory(p.category_slug);
        setPrice(centsToInput(p.price_cents));
        setPromo(centsToInput(p.promo_price_cents));
        setImages(p.images ?? []);
        setSizes(sortSizes(p.sizes ?? []));
        setStock(String(p.stock ?? 0));
        setWeight(String(p.weight_g ?? 300));
        setPointsPrice(p.points_price ? String(p.points_price) : "");
        setFeatured(!!p.featured);
        setActive(p.active !== false);
      })
      .catch((e) => setLoadError(e?.message ?? "Produto não encontrado"))
      .finally(() => setLoading(false));
  }, [id, isNew]);

  // avisa antes de fechar a aba com alterações não salvas
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const touch = <T,>(fn: (v: T) => void) => (v: T) => {
    setDirty(true);
    fn(v);
  };

  const priceC = parseMoney(price) ?? 0;
  const promoC = promo.trim() ? parseMoney(promo) : null;
  const finalPrice = promoC && promoC < priceC ? promoC : priceC;
  const totalStock = sizes.length ? sizes.reduce((n, s) => n + s.stock, 0) : parseInt(stock || "0", 10);
  const pts = pointsPrice ? parseInt(pointsPrice, 10) : 0;

  const toggleSize = (s: string) => {
    setDirty(true);
    setSizes((cur) => (cur.some((x) => x.size === s) ? cur.filter((x) => x.size !== s) : sortSizes([...cur, { size: s, stock: 0 }])));
  };
  const addCustomSize = () => {
    const s = customSize.trim().toUpperCase().slice(0, 8);
    if (!s) return;
    if (sizes.some((x) => x.size === s)) return toast("Esse tamanho já está na lista", "err");
    setDirty(true);
    setSizes((cur) => sortSizes([...cur, { size: s, stock: 0 }]));
    setCustomSize("");
  };
  const setSizeStock = (s: string, v: string) => {
    setDirty(true);
    setSizes((cur) => cur.map((x) => (x.size === s ? { ...x, stock: Math.min(100000, Math.max(0, parseInt(v.replace(/\D/g, "") || "0", 10))) } : x)));
  };

  const allSizes = useMemo(() => {
    const extra = sizes.map((s) => s.size).filter((s) => !SIZE_ORDER.includes(s));
    return [...SIZE_ORDER, ...extra];
  }, [sizes]);

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    setError("");
    if (name.trim().length < 2) return setError("Informe o nome do produto.");
    if (!/^[a-z0-9-]+$/.test(slug)) return setError("O endereço (slug) só pode ter letras minúsculas, números e hífen.");
    if (!category) return setError("Escolha a categoria.");
    if (!priceC || priceC <= 0) return setError("Informe um preço válido.");
    if (promoC !== null && (!promoC || promoC <= 0 || promoC >= priceC)) return setError("O preço promocional precisa ser menor que o preço normal.");
    const data: ProductInput = {
      name: name.trim(),
      slug,
      description: description.trim(),
      category_slug: category,
      price_cents: priceC,
      promo_price_cents: promoC,
      images,
      sizes,
      stock: sizes.length ? totalStock : Math.max(0, parseInt(stock || "0", 10)),
      weight_g: Math.max(10, parseInt(weight || "300", 10)),
      points_price: pts > 0 ? pts : null,
      featured,
      active,
    };
    setSaving(true);
    try {
      if (isNew) {
        const p = await api.createProduct(data);
        setDirty(false);
        toast("Produto cadastrado");
        navigate(`/produtos/${p.id}`, { replace: true });
      } else {
        await api.updateProduct(id, data);
        setDirty(false);
        toast("Alterações salvas");
      }
    } catch (err: any) {
      setError(err?.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async () => {
    if (!(await confirm({ title: "Desativar produto?", message: "Ele some da loja, mas continua nos pedidos antigos. Você pode reativar depois.", confirm: "Desativar", danger: true }))) return;
    try {
      await api.deactivateProduct(id);
      toast("Produto desativado");
      navigate("/produtos");
    } catch (err: any) {
      toast(err?.message ?? "Erro ao desativar", "err");
    }
  };

  const back = (
    <Link to="/produtos" className="back">
      <Icon name="chevron-left" size={16} /> Produtos
    </Link>
  );

  if (loading) return (<><PageHead title="Produto" back={back} /><Loading /></>);
  if (loadError) return (<><PageHead title="Produto" back={back} /><ErrorBox text={loadError} /></>);

  return (
    <form onSubmit={save}>
      <PageHead
        back={back}
        title={isNew ? "Novo produto" : name || "Produto"}
        subtitle={isNew ? "Preencha os dados e salve. Você pode editar tudo depois." : dirty ? "Há alterações não salvas." : "Tudo salvo."}
        actions={
          <>
            {!isNew && active && (
              <Button type="button" variant="ghost" onClick={deactivate}>
                Desativar
              </Button>
            )}
            <Button type="submit" loading={saving} icon="check">
              {isNew ? "Cadastrar produto" : "Salvar alterações"}
            </Button>
          </>
        }
      />
      {error && <ErrorBox text={error} />}

      <div className="grid-2-1">
        <div className="stack">
          <Card title="Informações">
            <div className="stack-sm">
              <Field
                label="Nome do produto"
                value={name}
                onChange={(e) => {
                  setDirty(true);
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                placeholder="Ex.: Camiseta Fiat Voluntas Tua"
                maxLength={120}
              />
              <Field
                label="Endereço na loja (slug)"
                value={slug}
                onChange={(e) => {
                  setDirty(true);
                  setSlugTouched(true);
                  setSlug(slugify(e.target.value));
                }}
                hint={`Aparece no link do produto: /product/${slug || "nome-do-produto"}`}
              />
              <TextArea label="Descrição" value={description} onChange={(e) => touch(setDescription)(e.target.value)} rows={6} maxLength={4000} hint={`${description.length}/4000`} />
            </div>
          </Card>

          <Card title="Fotos" actions={<span className="muted small">A primeira é a capa</span>}>
            <ImageUploader images={images} onChange={touch(setImages)} />
          </Card>

          <Card title="Tamanhos e estoque">
            <p className="muted small">Clique nos tamanhos que esta peça tem e informe o estoque de cada um. Sem tamanhos, use o estoque único.</p>
            <div className="chips-inline mt">
              {allSizes.map((s) => (
                <button type="button" key={s} className={`chip${sizes.some((x) => x.size === s) ? " on" : ""}`} onClick={() => toggleSize(s)}>
                  {s}
                </button>
              ))}
              <span className="custom-size">
                <input className="input input-xs" placeholder="Outro" value={customSize} maxLength={8} onChange={(e) => setCustomSize(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustomSize())} />
                <button type="button" className="btn btn-outline btn-sm" onClick={addCustomSize}>
                  +
                </button>
              </span>
            </div>
            {sizes.length > 0 ? (
              <div className="size-grid">
                {sizes.map((s) => (
                  <label key={s.size} className={`size-box${s.stock === 0 ? " out" : ""}`}>
                    <span>{s.size}</span>
                    <input className="input" inputMode="numeric" value={String(s.stock)} onChange={(e) => setSizeStock(s.size, e.target.value)} onFocus={(e) => e.target.select()} aria-label={`Estoque do tamanho ${s.size}`} />
                  </label>
                ))}
                <div className="size-total">
                  Total <strong>{num(totalStock)}</strong> un.
                </div>
              </div>
            ) : (
              <div className="mt">
                <Field label="Estoque (peça sem tamanho)" value={stock} inputMode="numeric" onChange={(e) => touch(setStock)(e.target.value.replace(/\D/g, ""))} />
              </div>
            )}
          </Card>
        </div>

        <div className="stack">
          <Card title="Preço">
            <div className="stack-sm">
              <Field label="Preço (R$)" value={price} inputMode="decimal" placeholder="89,90" onChange={(e) => touch(setPrice)(e.target.value)} />
              <Field
                label="Preço promocional (R$, opcional)"
                value={promo}
                inputMode="decimal"
                placeholder="Deixe vazio se não estiver em promoção"
                onChange={(e) => touch(setPromo)(e.target.value)}
                hint={promoC && priceC && promoC < priceC ? `${Math.round((1 - promoC / priceC) * 100)}% de desconto` : undefined}
              />
              {priceC > 0 && (
                <div className="price-preview">
                  Na loja: <strong>{money(finalPrice)}</strong>
                  {finalPrice < priceC && <span className="strike muted">{money(priceC)}</span>}
                </div>
              )}
            </div>
          </Card>

          <Card title="Santo Club · resgate com pontos">
            <Field
              label="Preço em pontos (opcional)"
              value={pointsPrice}
              inputMode="numeric"
              placeholder="Ex.: 900"
              onChange={(e) => touch(setPointsPrice)(e.target.value.replace(/\D/g, "").slice(0, 8))}
              hint="Com um valor aqui, a peça aparece em “Resgates” e o cliente pode trocá-la pelos pontos (paga só o frete). Vazio = não resgatável."
            />
            {pts > 0 && finalPrice > 0 && (
              <p className="club-ref">
                Com 1 ponto por real, o cliente junta {num(pts)} pontos gastando cerca de <strong>{money(pts * 100)}</strong> — a peça custa {money(finalPrice)}.
              </p>
            )}
          </Card>

          <Card title="Organização">
            <div className="stack-sm">
              <Select label="Categoria" value={category} onChange={(e) => touch(setCategory)(e.target.value)}>
                {!category && <option value="">Escolha…</option>}
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Field label="Peso com embalagem (gramas)" value={weight} inputMode="numeric" onChange={(e) => touch(setWeight)(e.target.value.replace(/\D/g, ""))} hint="Usado no cálculo do frete." />
              <Switch label="Mostrar em Destaques" checked={featured} onChange={touch(setFeatured)} />
              <Switch label="Ativo (visível na loja)" checked={active} onChange={touch(setActive)} />
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
