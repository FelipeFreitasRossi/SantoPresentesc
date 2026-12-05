/* Envio de fotos: arrastar e soltar ou escolher arquivos; reordenar e remover. */
import { useRef, useState, type DragEvent } from "react";

import { api, imageUrl } from "../lib/api";
import { useFeedback } from "../lib/feedback";
import { Icon } from "./Icon";

const MAX_MB = 5;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ImageUploader({ images, onChange, max = 10 }: { images: string[]; onChange: (v: string[]) => void; max?: number }) {
  const { toast } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState("");
  const latest = useRef(images);
  latest.current = images;

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).slice(0, Math.max(0, max - latest.current.length));
    if (!list.length) return toast(`Limite de ${max} fotos por produto`, "err");
    for (const f of list) {
      if (!TYPES.includes(f.type)) {
        toast(`${f.name}: envie JPG, PNG ou WEBP`, "err");
        continue;
      }
      if (f.size > MAX_MB * 1024 * 1024) {
        toast(`${f.name}: máximo de ${MAX_MB} MB`, "err");
        continue;
      }
      setBusy((n) => n + 1);
      try {
        const r = await api.uploadImage(f);
        onChange([...latest.current, r.url]);
      } catch (e: any) {
        toast(e?.message ?? "Erro ao enviar foto", "err");
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files?.length) upload(e.dataTransfer.files);
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const addUrl = () => {
    const u = url.trim();
    if (!/^https:\/\/\S+$/i.test(u)) return toast("Cole um endereço que comece com https://", "err");
    onChange([...images, u]);
    setUrl("");
  };

  return (
    <div>
      <div className="thumbs">
        {images.map((src, i) => (
          <figure key={src + i} className="thumb">
            <img src={imageUrl(src)} alt="" />
            {i === 0 && <span className="thumb-main">Capa</span>}
            <div className="thumb-actions">
              <button type="button" title="Mover para a esquerda" onClick={() => move(i, -1)} disabled={i === 0}>
                ‹
              </button>
              <button type="button" title="Remover" onClick={() => onChange(images.filter((_, k) => k !== i))}>
                <Icon name="trash" size={14} />
              </button>
              <button type="button" title="Mover para a direita" onClick={() => move(i, 1)} disabled={i === images.length - 1}>
                ›
              </button>
            </div>
          </figure>
        ))}
        {Array.from({ length: busy }).map((_, i) => (
          <div key={`b${i}`} className="thumb thumb-busy">
            <span className="spinner spinner-dark" />
          </div>
        ))}
        {images.length + busy < max && (
          <div
            className={`dropzone${over ? " over" : ""}`}
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
            role="button"
            tabIndex={0}
          >
            <Icon name="upload" size={22} />
            <span>Arraste fotos ou clique</span>
            <small>JPG, PNG ou WEBP · até {MAX_MB} MB</small>
          </div>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) upload(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="url-row">
        <input className="input" placeholder="Ou cole o endereço de uma imagem (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addUrl())} />
        <button type="button" className="btn btn-outline btn-sm" onClick={addUrl}>
          Adicionar
        </button>
      </div>
    </div>
  );
}
