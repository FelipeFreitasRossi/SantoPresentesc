import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Animated, Easing, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  useWindowDimensions, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/BackButton";
import { Icon } from "@/components/Icon";
import { ProductCard } from "@/components/ProductCard";
import { Button, Chip, EmptyState, Skeleton } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { api, type ProductQuery } from "@/services/api";
import { cachedCategories, getCategories } from "@/services/cache";
import type { Category, Product } from "@/types";

type Sort = NonNullable<ProductQuery["sort"]>;
const SORTS: { value: Sort; label: string }[] = [
  { value: "relevance", label: "Relevância" },
  { value: "popular", label: "Mais vendidos" },
  { value: "newest", label: "Novidades" },
  { value: "price_asc", label: "Menor preço" },
  { value: "price_desc", label: "Maior preço" },
];
const PRICES = [
  { key: "", label: "Todos os preços" },
  { key: "0-8000", label: "Até R$ 80", min: 0, max: 8000 },
  { key: "8000-15000", label: "R$ 80 a R$ 150", min: 8000, max: 15000 },
  { key: "15000-", label: "Acima de R$ 150", min: 15000 },
];
const LIMIT = 12;

export default function ShopScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ category?: string; focus?: string; t?: string }>();
  const inputRef = useRef<TextInput>(null);

  const [categories, setCategories] = useState<Category[]>(cachedCategories() ?? []);
  const [category, setCategory] = useState(params.category ?? "");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [sort, setSort] = useState<Sort>("relevance");
  const [price, setPrice] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const [items, setItems] = useState<Product[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const reqId = useRef(0);
  const filterAnim = useRef(new Animated.Value(0)).current;

  const gap = 14;
  const cols = width >= 900 ? 4 : width >= 640 ? 3 : 2;
  const cardW = (Math.min(width, 1200) - 40 - gap * (cols - 1)) / cols;

  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  // Navegação vinda da Home com categoria ou foco na busca
  useEffect(() => {
    if (params.category !== undefined) setCategory(params.category);
  }, [params.category, params.t]);
  useEffect(() => {
    if (params.focus) setTimeout(() => inputRef.current?.focus(), 400);
  }, [params.focus]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    Animated.timing(filterAnim, { toValue: showFilters ? 1 : 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [showFilters, filterAnim]);

  const fetchPage = useCallback(
    async (p: number) => {
      const id = ++reqId.current;
      const range = PRICES.find((x) => x.key === price);
      try {
        const r = await api.products({
          category: category || undefined, q: debouncedQ || undefined, sort,
          min_price: range?.min, max_price: range?.max, page: p, limit: LIMIT,
        });
        if (id !== reqId.current) return;
        setError("");
        setTotal(r.total);
        setPage(p);
        setItems((prev) => (p === 1 ? r.items : [...(prev ?? []), ...r.items]));
      } catch (e: any) {
        if (id !== reqId.current) return;
        setError(e?.message ?? "Erro ao carregar");
        if (p === 1) setItems([]);
      }
    },
    [category, debouncedQ, sort, price],
  );

  useEffect(() => {
    setItems(null);
    fetchPage(1);
  }, [fetchPage]);

  const loadMore = async () => {
    if (loadingMore || !items || items.length >= total) return;
    setLoadingMore(true);
    await fetchPage(page + 1);
    setLoadingMore(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchPage(1);
    setRefreshing(false);
  };

  const activeFilters = (sort !== "relevance" ? 1 : 0) + (price ? 1 : 0);

  const header = (
    <View>
      <View style={[styles.head, { paddingTop: insets.top + 14 }]}>
        <BackButton style={{ marginBottom: 10 }} />
        <Text style={styles.eyebrow}>TODO O CATÁLOGO</Text>
        <Text style={styles.title}>Loja</Text>
        <View style={styles.searchRow}>
          <View style={styles.search}>
            <Icon name="search" size={18} color={colors.muted} />
            <TextInput
              ref={inputRef}
              value={q}
              onChangeText={setQ}
              placeholder="Buscar oversized, moletom, babylook…"
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
            {!!q && (
              <Pressable onPress={() => setQ("")} hitSlop={10} accessibilityLabel="Limpar busca">
                <Icon name="close" size={16} color={colors.muted} />
              </Pressable>
            )}
          </View>
          <Pressable onPress={() => setShowFilters((s) => !s)} style={[styles.filterBtn, showFilters && { backgroundColor: colors.ink }]} accessibilityLabel="Filtros">
            <Icon name="filter" size={20} color={showFilters ? colors.cream : colors.ink} />
            {activeFilters > 0 && <View style={styles.filterDot}><Text style={styles.filterDotTxt}>{activeFilters}</Text></View>}
          </Pressable>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label="Tudo" active={!category} onPress={() => setCategory("")} />
        {categories.map((c) => (
          <Chip key={c.slug} label={c.name} active={category === c.slug} onPress={() => setCategory(c.slug)} />
        ))}
      </ScrollView>

      <Animated.View
        style={{
          overflow: "hidden",
          maxHeight: filterAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 140] }),
          opacity: filterAnim,
        }}
      >
        <Text style={styles.filterLabel}>ORDENAR</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {SORTS.map((s) => <Chip key={s.value} label={s.label} active={sort === s.value} onPress={() => setSort(s.value)} />)}
        </ScrollView>
        <Text style={styles.filterLabel}>PREÇO</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {PRICES.map((p) => <Chip key={p.key} label={p.label} active={price === p.key} onPress={() => setPrice(p.key)} />)}
        </ScrollView>
      </Animated.View>

      <Text style={styles.info}>
        {items ? (total ? `${items.length} de ${total} ${total === 1 ? "peça" : "peças"}${debouncedQ ? ` para “${debouncedQ}”` : ""}` : "") : " "}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <FlatList
        key={cols}
        data={items ?? []}
        keyExtractor={(p) => p.id}
        numColumns={cols}
        ListHeaderComponent={header}
        columnWrapperStyle={{ gap, paddingHorizontal: 20 }}
        contentContainerStyle={{ paddingBottom: 30, rowGap: 26, maxWidth: 1200, width: "100%", alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} />}
        renderItem={({ item, index }) => (
          <CardEntrance index={index % LIMIT}>
            <ProductCard product={item} width={cardW} />
          </CardEntrance>
        )}
        ListEmptyComponent={
          items === null ? (
            <View style={[styles.skelGrid, { gap }]}>
              {Array.from({ length: cols * 2 }).map((_, i) => (
                <View key={i} style={{ width: cardW }}>
                  <Skeleton style={{ height: cardW * 1.25, borderRadius: radius.lg }} />
                  <Skeleton style={{ height: 14, width: "70%", marginTop: 12 }} />
                  <Skeleton style={{ height: 14, width: "40%", marginTop: 8 }} />
                </View>
              ))}
            </View>
          ) : error ? (
            <View style={{ alignItems: "center", padding: 30, gap: 14 }}>
              <Text style={styles.err}>{error}</Text>
              <Button title="Tentar de novo" variant="outline" onPress={() => fetchPage(1)} />
            </View>
          ) : (
            <EmptyState
              icon="search"
              title="Nada por aqui"
              text={debouncedQ ? `Não encontramos peças para “${debouncedQ}”.` : "Nenhuma peça com esses filtros."}
              action={{ label: "Limpar filtros", onPress: () => { setQ(""); setCategory(""); setPrice(""); setSort("relevance"); } }}
            />
          )
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.gold} style={{ marginTop: 20 }} /> : null}
      />
    </View>
  );
}

function CardEntrance({ index, children }: { index: number; children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 600, delay: (index % 6) * 70, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, index]);
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 20 },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold },
  title: { fontFamily: fonts.display, fontSize: 44, color: colors.ink, lineHeight: 50 },
  searchRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  search: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 10, height: 48, borderRadius: radius.pill,
    backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16,
  },
  searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 14.5, color: colors.ink, padding: 0 },
  filterBtn: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  filterDot: { position: "absolute", top: 4, right: 4, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" },
  filterDotTxt: { fontFamily: fonts.bold, fontSize: 9, color: colors.white },
  chips: { gap: 8, paddingHorizontal: 20, paddingVertical: 12 },
  filterLabel: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 2, color: colors.muted, paddingHorizontal: 20, marginTop: 4 },
  info: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, paddingHorizontal: 20, marginBottom: 4 },
  skelGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 20, rowGap: 26 },
  err: { fontFamily: fonts.medium, color: colors.err, textAlign: "center" },
});
