import { useCallback, useEffect, useState } from "react";

import { ImageUploader } from "../components/ImageUploader";
import { Button, Card, Empty, ErrorBox, Field, Loading, PageHead } from "../components/ui";
import { api, imageUrl } from "../lib/api";
import { useFeedback } from "../lib/feedback";
import { slugify } from "../lib/format";
import type { Category } from "../lib/types";

type Draft = { slug: string; name: string; tagline: string; image: string | null; order: string };
const EMPTY: Draft = { slug: "", name: "", tagline: "", image: null, order: "0" };

export default function Categories() {
  const { toast } = useFeedback();
  const [items, setItems] = useState<Category[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null); // slug, "novo" ou null
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await api.categories());
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const open = (c?: Category) => {
    setEditing(c ? c.slug : "novo");
    setDraft(c ? { slug: c.slug, name: c.name, tagline: c.tagline ?? "", image: c.image ?? null, order: String(c.order ?? 0) } : { ...EMPTY, order: String(items?.length ?? 0) });
  };

  const save = async () => {
    if (draft.name.trim().length < 2) return toast("Informe o nome da categoria", "err");
    if (!/^[a-z0-9-]+$/.test(draft.slug)) return toast("Endereço inválido: use letras minúsculas, números e hífen", "err");
    setSaving(true);
    try {
      const body = { name: draft.name.trim(), tagline: draft.tagline.trim() || null, image: draft.image, order: parseInt(draft.order || "0", 10) };
      if (editing === "novo") await api.createCategory({ slug: draft.slug, ...body });
      else await api.updateCategory(editing!, body);
      toast(editing === "novo" ? "Categoria criada" : "Categoria salva");
      setEditing(null);
      load();
    } catch (e: any) {
      toast(e?.message ?? "Erro ao salvar", "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHead
        title="Categorias"
        subtitle="Aparecem na página inicial e nos filtros da loja, na ordem definida aqui."
        actions={
          <Button icon="plus" onClick={() => open()}>
            Nova categoria
          </Button>
        }
      />
      {error && <ErrorBox text={error} onRetry={load} />}

      {editing && (
        <Card title={editing === "novo" ? "Nova categoria" : `Editar: ${draft.name}`} className="editor">
          <div className="grid-form">
            <Field
              label="Nome"
              value={draft.name}
              maxLength={60}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value, slug: editing === "novo" ? slugify(e.target.value).slice(0, 60) : d.slug }))}
            />
            <Field label="Endereço (slug)" value={draft.slug} disabled={editing !== "novo"} hint={editing !== "novo" ? "Não pode ser alterado depois de criado." : undefined} onChange={(e) => setDraft((d) => ({ ...d, slug: slugify(e.target.value).slice(0, 60) }))} />
            <Field label="Frase de apoio (opcional)" value={draft.tagline} maxLength={120} onChange={(e) => setDraft((d) => ({ ...d, tagline: e.target.value }))} />
            <Field label="Ordem" value={draft.order} inputMode="numeric" onChange={(e) => setDraft((d) => ({ ...d, order: e.target.value.replace(/[^\d-]/g, "") }))} hint="Menor aparece primeiro." />
          </div>
          <div className="mt">
            <span className="field-label">Imagem</span>
            <ImageUploader images={draft.image ? [draft.image] : []} onChange={(v) => setDraft((d) => ({ ...d, image: v[v.length - 1] ?? null }))} max={1} />
          </div>
          <div className="row-end mt">
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save} loading={saving} icon="check">
              Salvar
            </Button>
          </div>
        </Card>
      )}

      {!items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Card>
          <Empty icon="folder" title="Nenhuma categoria" text="Crie a primeira para organizar seus produtos." />
        </Card>
      ) : (
        <div className="cat-grid">
          {items.map((c) => (
            <button key={c.slug} className="cat-card" onClick={() => open(c)}>
              <div className="cat-img">{c.image ? <img src={imageUrl(c.image)} alt="" /> : <div className="img-ph" />}</div>
              <div className="cat-info">
                <span className="muted small">#{c.order}</span>
                <strong>{c.name}</strong>
                <span className="muted small">{c.tagline || c.slug}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
