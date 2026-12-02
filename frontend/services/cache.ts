import type { Category } from "@/types";
import { api } from "./api";

/** Categorias mudam pouco: carregadas uma vez (na abertura do app) e reaproveitadas. */
let categories: Category[] | null = null;
let pending: Promise<Category[]> | null = null;

export function getCategories(force = false): Promise<Category[]> {
  if (categories && !force) return Promise.resolve(categories);
  if (!pending || force) {
    pending = api
      .categories()
      .then((c) => {
        categories = c;
        return c;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export function cachedCategories() {
  return categories;
}
