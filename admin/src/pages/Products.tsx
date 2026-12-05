import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Icon } from "../components/Icon";
import { Button, Card, Empty, ErrorBox, Loading, PageHead } from "../components/ui";
import { api, imageUrl } from "../lib/api";
import { money, num, priceOf } from "../lib/format";
import { navigate } from "../lib/router";
import type { Category, Product } from "../lib/types";

type Filter = "all" | "active" | "inactive" | "low" | "reward";

export default function Products() {
  const [items, setItems] = useState<Product[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const qRef = useRef("");
  qRef.current = q;
  const [cat, setCat] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api.products(qRef.current.trim() || undefined), api.categories()]);
      setItems(p);
      setCats(c);
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar produtos");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const catName = useMemo(() => Object.fromEntries(cats.map((c) => [c.slug, c.name])), [cats]);

  const shown = (items ?? []).filter((p) => {
    if (cat && p.category_slug !== cat) return false;
    if (filter === "active") return p.active !== false;
    if (filter === "inactive") return p.active === false;
    if (filter === "low") return p.sizes.length ? p.sizes.some((s) => s.stock <= 3) : p.stock <= 5;
    if (filter === "reward") return !!p.points_price;
    return true;
  });

  return (
    <>
      <PageHead
        title="Produtos"
        subtitle={items ? `${num(items.length)} produto(s) cadastrados` : undefined}
        actions={
          <Button icon="plus" onClick={() => navigate("/produtos/novo")}>
            Novo produto
          </Button>
        }
      />
      <div className="toolbar">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
        >
          <Icon name="search" />
          <input placeholder="Buscar pelo nome e tecle Enter" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <select className="input select-sm" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas as categorias</option>
          {cats.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select className="input select-sm" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">Todos</option>
          <option value="active">Ativos</option>
          <option value="inactive">Desativados</option>
          <option value="low">Estoque baixo</option>
          <option value="reward">Resgatáveis com pontos</option>
        </select>
      </div>

      {error && <ErrorBox text={error} onRetry={load} />}
      <Card pad={false}>
        {!items ? (
          <Loading />
        ) : shown.length === 0 ? (
          <Empty icon="shirt" title="Nenhum produto encontrado" action={<Button small icon="plus" onClick={() => navigate("/produtos/novo")}>Cadastrar produto</Button>} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Categoria</th>
                  <th>Preço</th>
                  <th>Estoque por tamanho</th>
                  <th>Santo Club</th>
                  <th className="right">Vendidos</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const price = priceOf(p);
                  return (
                    <tr key={p.id} className={`row-link${p.active === false ? " row-off" : ""}`} onClick={() => navigate(`/produtos/${p.id}`)}>
                      <td>
                        <div className="prod-cell">
                          {p.images?.[0] ? <img src={imageUrl(p.images[0])} alt="" /> : <div className="img-ph" />}
                          <div>
                            <div className="strong">{p.name}</div>
                            <div className="muted small">
                              {p.active === false ? "Desativado" : "Ativo"}
                              {p.featured ? " · Destaque" : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{catName[p.category_slug] ?? p.category_slug}</td>
                      <td>
                        <div className="strong">{money(price)}</div>
                        {price < p.price_cents && <div className="muted small strike">{money(p.price_cents)}</div>}
                      </td>
                      <td>
                        {p.sizes.length ? (
                          <div className="chips-inline">
                            {p.sizes.map((s) => (
                              <span key={s.size} className={`size-chip${s.stock === 0 ? " out" : s.stock <= 3 ? " low" : ""}`}>
                                {s.size} {s.stock}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className={`size-chip${p.stock === 0 ? " out" : p.stock <= 5 ? " low" : ""}`}>{p.stock} un.</span>
                        )}
                      </td>
                      <td>{p.points_price ? <span className="tag-gold">★ {num(p.points_price)} pts</span> : <span className="muted">—</span>}</td>
                      <td className="right">{num(p.sold_count ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
