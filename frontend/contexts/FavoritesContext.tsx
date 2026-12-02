import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { api } from "@/services/api";
import { localStore } from "@/services/storage";
import type { Product } from "@/types";
import { useAuth } from "./AuthContext";

const GUEST_KEY = "santo.favs.guest";

interface FavoritesContextValue {
  items: Product[];
  isFav(id: string): boolean;
  /** Retorna true se passou a ser favorito. Lança erro se a API falhar (estado é revertido). */
  toggle(product: Product): Promise<boolean>;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const [map, setMap] = useState<Map<string, Product>>(new Map());
  const mapRef = useRef(map);
  mapRef.current = map;

  // Carrega favoritos: do servidor (logado) ou do aparelho (visitante).
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    (async () => {
      const guest = await localStore.get<Product[]>(GUEST_KEY, []);
      if (user) {
        // favoritos feitos como visitante passam para a conta
        for (const p of guest) {
          try {
            await api.addFavorite(p.id);
          } catch {}
        }
        if (guest.length) await localStore.set(GUEST_KEY, []);
        try {
          const res = await api.favorites();
          if (alive) setMap(new Map(res.products.map((p) => [p.id, p])));
        } catch {}
      } else if (alive) {
        setMap(new Map(guest.map((p) => [p.id, p])));
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.id, ready]);

  const toggle = useCallback(
    async (p: Product) => {
      const prev = mapRef.current;
      const willLike = !prev.has(p.id);
      const next = new Map(prev);
      if (willLike) next.set(p.id, p);
      else next.delete(p.id);
      mapRef.current = next;
      setMap(next);
      try {
        if (user) {
          if (willLike) await api.addFavorite(p.id);
          else await api.removeFavorite(p.id);
        } else {
          await localStore.set(GUEST_KEY, [...next.values()]);
        }
      } catch (e) {
        mapRef.current = prev;
        setMap(prev);
        throw e;
      }
      return willLike;
    },
    [user],
  );

  const value = useMemo(
    () => ({ items: [...map.values()], isFav: (id: string) => map.has(id), toggle }),
    [map, toggle],
  );
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error("useFavorites precisa estar dentro de FavoritesProvider");
  return ctx;
}
