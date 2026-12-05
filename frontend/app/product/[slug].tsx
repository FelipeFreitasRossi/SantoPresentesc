import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated, Easing, FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddToCartButton } from "@/components/AddToCartButton";
import { HeartButton } from "@/components/HeartButton";
import { RewardButton } from "@/components/RewardButton";
import { Icon } from "@/components/Icon";
import { CATEGORY_LABEL, ProductCard } from "@/components/ProductCard";
import { Button, QtyStepper, Skeleton, SmartImage } from "@/components/ui";
import { colors, fonts, radius, SIZE_ORDER } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/services/api";
import { discountPct, money, pointsFor, priceOf } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { Product } from "@/types";

export default function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [error, setError] = useState("");
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [sizeMsg, setSizeMsg] = useState("");
  const [page, setPage] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const scrollY = useRef(new Animated.Value(0)).current;
  const zoom = useRef(new Animated.Value(1)).current;
  const sizeShake = useRef(new Animated.Value(0)).current;
  const imageRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);

  const mediaW = Math.min(width, 700);
  const mediaH = mediaW * 1.2;

  const load = async () => {
    setError("");
    try {
      const r = await api.product(String(slug));
      setProduct(r.product);
      setRelated(r.related);
      setSize(r.product.sizes?.length === 1 && r.product.sizes[0].stock > 0 ? r.product.sizes[0].size : null);
      setQty(1);
      setPage(0);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar");
    }
  };

  useEffect(() => {
    setProduct(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const toggleZoom = () => {
    haptic.light();
    const next = !zoomed;
    setZoomed(next);
    Animated.spring(zoom, { toValue: next ? 1.8 : 1, friction: 7, useNativeDriver: true }).start();
  };

  const missingSize = () => {
    setSizeMsg("Escolha um tamanho para continuar");
    haptic.error();
    sizeShake.setValue(0);
    Animated.sequence([
      Animated.timing(sizeShake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(sizeShake, { toValue: -1, duration: 60, useNativeDriver: true }),
      Animated.timing(sizeShake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(sizeShake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

  if (error) {
    return (
      <View style={[styles.center, { paddingTop: insets.top + 40 }]}>
        <Text style={styles.err}>{error}</Text>
        <Button title="Tentar de novo" variant="outline" onPress={load} style={{ marginTop: 16 }} />
        <Button title="Voltar" variant="primary" onPress={back} style={{ marginTop: 10 }} />
      </View>
    );
  }

  const imgTranslate = scrollY.interpolate({ inputRange: [-mediaH, 0, mediaH], outputRange: [-mediaH / 2, 0, mediaH * 0.4] });
  const imgScale = scrollY.interpolate({ inputRange: [-mediaH, 0], outputRange: [2, 1], extrapolateRight: "clamp" });
  const barBg = scrollY.interpolate({ inputRange: [mediaH * 0.6, mediaH * 0.85], outputRange: [0, 1], extrapolate: "clamp" });

  const p = product;
  const price = p ? priceOf(p) : 0;
  const pct = p ? discountPct(p) : 0;
  const sizes = p ? [...(p.sizes ?? [])].sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size)) : [];
  const selectedStock = p ? (sizes.length ? sizes.find((s) => s.size === size)?.stock ?? null : p.stock) : 0;
  const images = p?.images?.length ? p.images : [undefined];

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Animated.ScrollView
        ref={scrollRef as any}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
      >
        <View style={{ height: mediaH, overflow: "hidden", backgroundColor: colors.sand, alignSelf: "center", width: mediaW }}>
          {p ? (
            <Animated.View ref={imageRef as any} collapsable={false} style={[StyleSheet.absoluteFill, { transform: [{ translateY: imgTranslate }, { scale: imgScale }] }]}>
              <FlatList
                data={images}
                horizontal
                pagingEnabled
                scrollEnabled={!zoomed}
                showsHorizontalScrollIndicator={false}
                keyExtractor={(_, i) => String(i)}
                onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / mediaW))}
                renderItem={({ item }) => (
                  <Pressable onPress={toggleZoom} style={{ width: mediaW, height: mediaH, overflow: "hidden" }} accessibilityLabel="Ampliar foto">
                    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]}>
                      <SmartImage uri={item} style={StyleSheet.absoluteFill} />
                    </Animated.View>
                  </Pressable>
                )}
              />
            </Animated.View>
          ) : (
            <Skeleton style={StyleSheet.absoluteFill} />
          )}
          {images.length > 1 && (
            <View style={styles.dots}>
              {images.map((_, i) => <View key={i} style={[styles.dot, i === page && styles.dotOn]} />)}
            </View>
          )}
          {p && !zoomed && <Text style={styles.zoomHint}>Toque para ampliar</Text>}
        </View>

        <View style={styles.sheet}>
          {!p ? (
            <View style={{ gap: 12 }}>
              <Skeleton style={{ height: 14, width: 90 }} />
              <Skeleton style={{ height: 36, width: "80%" }} />
              <Skeleton style={{ height: 22, width: 120 }} />
              <Skeleton style={{ height: 80 }} />
            </View>
          ) : (
            <>
              <Text style={styles.cat}>{(CATEGORY_LABEL[p.category_slug] ?? p.category_slug).toUpperCase()}</Text>
              <Text style={styles.name}>{p.name}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.price}>{money(price)}</Text>
                {pct > 0 && <Text style={styles.old}>{money(p.price_cents)}</Text>}
                {pct > 0 && <View style={styles.saleTag}><Text style={styles.saleTxt}>-{pct}%</Text></View>}
              </View>
              <Text style={styles.pts}>Ganhe +{pointsFor(price, user?.loyalty.rules.points_per_real ?? 1)} pontos Santo Club nesta peça</Text>

              {sizes.length > 0 && (
                <View style={{ marginTop: 22 }}>
                  <Text style={styles.label}>TAMANHO{size ? `: ${size}` : ""}</Text>
                  <Animated.View
                    style={[styles.sizes, { transform: [{ translateX: sizeShake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] }) }] }]}
                  >
                    {sizes.map((s) => (
                      <SizeChip
                        key={s.size}
                        label={s.size}
                        selected={size === s.size}
                        disabled={s.stock === 0}
                        onPress={() => {
                          if (s.stock === 0) {
                            haptic.error();
                            setSizeMsg(`Tamanho ${s.size} esgotado no momento`);
                            return;
                          }
                          setSize(s.size);
                          setQty((q) => Math.min(q, s.stock));
                          setSizeMsg("");
                          haptic.select();
                        }}
                      />
                    ))}
                  </Animated.View>
                  {!!sizeMsg && <Text style={styles.sizeMsg}>{sizeMsg}</Text>}
                </View>
              )}

              <StockLine stock={selectedStock ?? p.stock} chooseSize={sizes.length > 0 && !size} />

              <View style={styles.buyRow}>
                <QtyStepper value={qty} onChange={setQty} max={Math.max(1, Math.min(selectedStock ?? p.stock, 20))} big />
                <AddToCartButton
                  product={p}
                  imageRef={imageRef}
                  variant={size}
                  qty={qty}
                  needsVariant={sizes.length > 0 && !size}
                  onMissingVariant={missingSize}
                  big
                  style={{ flex: 1 }}
                />
                <HeartButton product={p} size={54} bordered />
              </View>
              <RewardButton
                product={p}
                imageRef={imageRef}
                variant={size}
                needsVariant={sizes.length > 0 && !size}
                onMissingVariant={missingSize}
              />

              <Text style={styles.label}>DESCRIÇÃO</Text>
              <Text style={styles.desc}>{p.description}</Text>
            </>
          )}
        </View>

        {related.length > 0 && (
          <View style={{ marginTop: 10 }}>
            <Text style={styles.relTitle}>Combina com você</Text>
            <FlatList
              horizontal
              data={related}
              keyExtractor={(r) => r.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
              renderItem={({ item }) => <ProductCard product={item} width={180} />}
            />
          </View>
        )}
      </Animated.ScrollView>

      {/* Barra superior flutuante */}
      <View style={[styles.topBar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, styles.topBarBg, { opacity: barBg }]} />
        <Pressable onPress={back} style={styles.roundBtn} hitSlop={8} accessibilityLabel="Voltar">
          <Icon name="chevron-left" size={22} />
        </Pressable>
        <Animated.Text style={[styles.topTitle, { opacity: barBg }]} numberOfLines={1}>{p?.name ?? ""}</Animated.Text>
        <Pressable onPress={() => router.navigate("/cart")} style={styles.roundBtn} hitSlop={8} accessibilityLabel="Sacola">
          <Icon name="bag" size={20} />
        </Pressable>
      </View>
    </View>
  );
}

function SizeChip({ label, selected, disabled, onPress }: { label: string; selected: boolean; disabled?: boolean; onPress: () => void }) {
  const v = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: selected ? 1 : 0, friction: 6, useNativeDriver: false }).start();
  }, [selected, v]);
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected, disabled }} accessibilityLabel={`Tamanho ${label}${disabled ? ", esgotado" : ""}`}>
      <Animated.View
        style={[
          styles.size,
          {
            backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [colors.paper, colors.ink] }),
            borderColor: v.interpolate({ inputRange: [0, 1], outputRange: [colors.line, colors.ink] }),
            transform: [{ scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.1, 1] }) }],
          },
        ]}
      >
        <Text style={[styles.sizeTxt, selected && { color: colors.cream }, disabled && styles.sizeOff]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

function StockLine({ stock, chooseSize }: { stock: number; chooseSize?: boolean }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const color = stock === 0 ? colors.err : stock <= 5 ? colors.gold : colors.ok;
  const text = chooseSize
    ? stock === 0 ? "Esgotado no momento" : "Escolha o tamanho para ver a disponibilidade"
    : stock === 0 ? "Esgotado neste tamanho" : stock <= 5 ? `Restam apenas ${stock} unidade${stock > 1 ? "s" : ""}` : "Em estoque, pronto para envio";
  return (
    <View style={styles.stock}>
      <View style={{ width: 10, height: 10, alignItems: "center", justifyContent: "center" }}>
        <Animated.View
          style={{
            position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: color,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
          }}
        />
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      </View>
      <Text style={styles.stockTxt}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", padding: 24, backgroundColor: colors.cream },
  err: { fontFamily: fonts.medium, color: colors.err, textAlign: "center" },
  dots: { position: "absolute", bottom: 40, alignSelf: "center", flexDirection: "row", gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.5)" },
  dotOn: { backgroundColor: colors.white, width: 20 },
  zoomHint: {
    position: "absolute", bottom: 36, right: 16, fontFamily: fonts.semibold, fontSize: 11, color: colors.white,
    backgroundColor: "rgba(28,24,21,0.45)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, overflow: "hidden",
  },
  sheet: {
    marginTop: -24, backgroundColor: colors.cream, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingTop: 26,
    width: "100%", maxWidth: 700, alignSelf: "center",
  },
  cat: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 2, color: colors.muted },
  name: { fontFamily: fonts.display, fontSize: 36, lineHeight: 39, color: colors.ink, marginTop: 4 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
  price: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  old: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, textDecorationLine: "line-through" },
  saleTag: { backgroundColor: colors.primary, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3 },
  saleTxt: { fontFamily: fonts.bold, fontSize: 11, color: colors.cream },
  pts: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.gold, marginTop: 6 },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 2, color: colors.muted, marginBottom: 10, marginTop: 6 },
  sizes: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  size: { minWidth: 54, height: 48, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  sizeTxt: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  sizeOff: { color: colors.muted, textDecorationLine: "line-through", opacity: 0.5 },
  sizeMsg: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.err, marginTop: 8 },
  stock: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 20 },
  stockTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  buyRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 20, marginBottom: 26 },
  desc: { fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: "#4A423D" },
  relTitle: { fontFamily: fonts.display, fontSize: 28, color: colors.ink, paddingHorizontal: 20, marginBottom: 14 },
  topBar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 8 },
  topBarBg: { backgroundColor: "rgba(245,240,228,0.97)", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  roundBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(252,252,248,0.95)", alignItems: "center", justifyContent: "center" },
  topTitle: { flex: 1, textAlign: "center", fontFamily: fonts.display, fontSize: 19, color: colors.ink },
});
