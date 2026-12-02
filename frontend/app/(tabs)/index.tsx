import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, FlatList, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { BrandLogo, Wordmark } from "@/components/Logo";
import { MemberCard } from "@/components/MemberCard";
import { ProductCard } from "@/components/ProductCard";
import { Reveal, useRevealRoot } from "@/components/Reveal";
import { Button, Eyebrow, PressableScale, SectionHeader, Skeleton, SmartImage } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/services/api";
import { whenBooted } from "@/services/boot";
import { cachedCategories, getCategories } from "@/services/cache";
import type { Category, Product } from "@/types";

const HERO_IMG = "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=1400&q=80&auto=format&fit=crop";

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user } = useAuth();
  const scrollY = useRef(new Animated.Value(0)).current;
  const { RevealProvider, notify } = useRevealRoot();
  const heroH = Math.max(520, height * 0.78);

  const [categories, setCategories] = useState<Category[] | null>(cachedCategories());
  const [featured, setFeatured] = useState<Product[] | null>(null);
  const [newest, setNewest] = useState<Product[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (force = false) => {
    setError("");
    try {
      const [cats, feat, news] = await Promise.all([
        getCategories(force),
        api.products({ featured: true, limit: 10 }),
        api.products({ sort: "newest", limit: 4 }),
      ]);
      setCategories(cats);
      setFeatured(feat.items);
      setNewest(news.items);
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  /* ----- animações de rolagem ----- */
  const barBg = scrollY.interpolate({ inputRange: [heroH * 0.45, heroH * 0.7], outputRange: [0, 1], extrapolate: "clamp" });
  const heroTranslate = scrollY.interpolate({ inputRange: [-heroH, 0, heroH], outputRange: [-heroH / 2, 0, heroH * 0.45] });
  const heroScale = scrollY.interpolate({ inputRange: [-heroH, 0], outputRange: [2, 1], extrapolateRight: "clamp" });
  const heroFade = scrollY.interpolate({ inputRange: [0, heroH * 0.6], outputRange: [1, 0], extrapolate: "clamp" });
  const contentShift = scrollY.interpolate({ inputRange: [0, heroH], outputRange: [0, -60], extrapolate: "clamp" });

  const cardW = Math.min(220, width * 0.56);
  const gridW = (width - 40 - 14) / 2;

  return (
    <RevealProvider>
      <View style={{ flex: 1, backgroundColor: colors.cream }}>
        <Animated.ScrollView
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: notify })}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} progressViewOffset={insets.top + 60} />}
          showsVerticalScrollIndicator={false}
        >
          {/* HERO */}
          <View style={{ height: heroH, overflow: "hidden", backgroundColor: colors.night }}>
            <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: heroTranslate }, { scale: heroScale }] }]}>
              <SmartImage uri={HERO_IMG} style={StyleSheet.absoluteFill} />
            </Animated.View>
            <LinearGradient
              colors={["rgba(20,17,16,0.35)", "rgba(20,17,16,0.55)", "rgba(20,17,16,0.95)"]}
              locations={[0, 0.5, 1]}
              style={StyleSheet.absoluteFill}
            />
            <Animated.View style={[styles.heroContent, { paddingBottom: 46, opacity: heroFade, transform: [{ translateY: contentShift }] }]}>
              <HeroIntro onShop={() => router.navigate("/shop")} onClub={() => router.navigate({ pathname: "/profile", params: { tab: "club" } })} />
            </Animated.View>
          </View>

          <Marquee />

          {/* CATEGORIAS */}
          <View style={styles.section}>
            <Reveal><SectionHeader eyebrow="Encontre seu estilo" title="Categorias" /></Reveal>
            <View style={styles.catGrid}>
              {(categories ?? Array.from({ length: 4 })).map((c, i) =>
                c ? (
                  <Reveal key={(c as Category).slug} delay={(i % 2) * 90} style={{ width: gridW }}>
                    <CategoryCard category={c as Category} height={i === 0 || i === 3 ? 240 : 190} />
                  </Reveal>
                ) : (
                  <Skeleton key={i} style={{ width: gridW, height: 200, borderRadius: radius.lg }} />
                ),
              )}
            </View>
          </View>

          {/* DESTAQUES */}
          <View style={[styles.section, { backgroundColor: colors.sand }]}>
            <Reveal>
              <SectionHeader eyebrow="Mais amados" title="Destaques" action={{ label: "Ver tudo", onPress: () => router.navigate("/shop") }} />
            </Reveal>
            {error ? (
              <ErrorBox message={error} onRetry={() => load(true)} />
            ) : (
              <FlatList
                horizontal
                data={featured ?? []}
                keyExtractor={(p) => p.id}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
                snapToInterval={cardW + 14}
                decelerationRate="fast"
                ListEmptyComponent={
                  featured ? null : (
                    <View style={{ flexDirection: "row", gap: 14 }}>
                      {[0, 1].map((i) => <Skeleton key={i} style={{ width: cardW, height: cardW * 1.25 + 80, borderRadius: radius.lg }} />)}
                    </View>
                  )
                }
                renderItem={({ item, index }) => (
                  <Reveal delay={index * 70} from={18}>
                    <ProductCard product={item} width={cardW} />
                  </Reveal>
                )}
              />
            )}
          </View>

          {/* EDITORIAL */}
          <View style={styles.editorial}>
            <View style={styles.editorialMark} pointerEvents="none"><BrandLogo height={360} variant="light" opacity={0.06} /></View>
            <Reveal><Eyebrow light>Fé que se veste</Eyebrow></Reveal>
            <Reveal delay={80}>
              <Text style={styles.editorialTitle}>
                Roupas para quem leva{"\n"}<Text style={styles.editorialEm}>a fé no peito</Text>
              </Text>
            </Reveal>
            {[
              { icon: "star" as const, t: "Pontos em cada compra", d: "No Santo Club cada real vira pontos, e pontos viram desconto." },
              { icon: "truck" as const, t: "Frete grátis acima de R$ 299", d: "Na entrega padrão, para todo o Brasil." },
              { icon: "check" as const, t: "Pedido acompanhado", d: "Veja cada etapa, do pagamento até a sua porta." },
            ].map((p, i) => (
              <Reveal key={p.t} delay={150 + i * 110}>
                <View style={styles.perk}>
                  <View style={styles.perkIc}><Icon name={p.icon} size={18} color={colors.gold2} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.perkT}>{p.t}</Text>
                    <Text style={styles.perkD}>{p.d}</Text>
                  </View>
                </View>
              </Reveal>
            ))}
          </View>

          {/* NOVIDADES */}
          <View style={styles.section}>
            <Reveal>
              <SectionHeader eyebrow="Acabou de chegar" title="Novidades" action={{ label: "Ver loja", onPress: () => router.navigate("/shop") }} />
            </Reveal>
            <View style={styles.grid}>
              {(newest ?? [null, null, null, null]).map((p, i) =>
                p ? (
                  <Reveal key={p.id} delay={(i % 2) * 100} style={{ width: gridW }}>
                    <ProductCard product={p} width={gridW} />
                  </Reveal>
                ) : (
                  <Skeleton key={i} style={{ width: gridW, height: gridW * 1.25 + 80, borderRadius: radius.lg }} />
                ),
              )}
            </View>
          </View>

          {/* SANTO CLUB */}
          <ClubTeaser width={width} />

          <View style={[styles.footer, { paddingBottom: 30 }]}>
            <BrandLogo height={120} variant="light" />
            <Text style={styles.footerTxt}>Moda católica com propósito. Pagamento por Pix ou cartão de crédito.</Text>
            <Text style={styles.footerSmall}>© {new Date().getFullYear()} SantoPresentesc</Text>
          </View>
        </Animated.ScrollView>

        {/* Barra superior que ganha fundo ao rolar */}
        <View style={[styles.topBar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
          <Animated.View style={[StyleSheet.absoluteFill, styles.topBarBg, { opacity: barBg }]} />
          <View style={styles.topBarRow} pointerEvents="box-none">
            <View>
              <Animated.View style={{ opacity: barBg.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
                <Wordmark light size={20} />
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, { opacity: barBg }]}>
                <Wordmark size={20} />
              </Animated.View>
            </View>
            <Pressable onPress={() => router.navigate({ pathname: "/shop", params: { focus: "1" } })} hitSlop={10} style={styles.searchBtn} accessibilityLabel="Buscar">
              <Animated.View style={{ opacity: barBg.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
                <Icon name="search" size={22} color={colors.white} />
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, styles.center, { opacity: barBg }]}>
                <Icon name="search" size={22} color={colors.ink} />
              </Animated.View>
            </Pressable>
          </View>
        </View>
      </View>
    </RevealProvider>
  );
}

/* ---------- Título do hero: linhas sobem depois da tela de carregamento ---------- */
function HeroIntro({ onShop, onClub }: { onShop: () => void; onClub: () => void }) {
  const a = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;
  useEffect(
    () =>
      whenBooted(() => {
        Animated.stagger(
          130,
          a.map((v) => Animated.timing(v, { toValue: 1, duration: 950, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true })),
        ).start();
      }),
    [a],
  );
  const rise = (v: Animated.Value, d = 50) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [d, 0] }) }],
  });
  return (
    <View>
      <Animated.View style={rise(a[0], 20)}><Eyebrow light>Moda católica</Eyebrow></Animated.View>
      <View style={{ overflow: "hidden" }}>
        <Animated.Text style={[styles.heroTitle, rise(a[1], 70)]}>Vista sua</Animated.Text>
      </View>
      <View style={{ overflow: "hidden" }}>
        <Animated.Text style={[styles.heroTitle, styles.heroEm, rise(a[2], 70)]}>fé com estilo</Animated.Text>
      </View>
      <Animated.View style={rise(a[3], 24)}>
        <Text style={styles.heroLead}>Oversized, camisetas estampadas, moletons e babylooks para levar o Evangelho no dia a dia.</Text>
        <View style={styles.heroCta}>
          <Button title="Ver coleção" variant="gold" onPress={onShop} />
          <Button title="Santo Club" variant="ghost" onPress={onClub} />
        </View>
      </Animated.View>
    </View>
  );
}

function Marquee() {
  const x = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!w) return;
    x.setValue(0);
    const loop = Animated.loop(Animated.timing(x, { toValue: -w, duration: w * 28, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [w, x]);
  const items = ["Frete grátis acima de R$ 299", "100 pontos de boas-vindas no Santo Club", "Pix ou cartão de crédito", "Oversized · Camisetas · Moletons · Babylooks"];
  const Row = ({ onLayout }: { onLayout?: (e: any) => void }) => (
    <View style={styles.marqueeRow} onLayout={onLayout}>
      {items.map((t) => (
        <View key={t} style={styles.marqueeItem}>
          <Text style={styles.marqueeTxt}>{t}</Text>
          <Text style={styles.marqueeStar}>✦</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.marquee}>
      <Animated.View style={{ flexDirection: "row", transform: [{ translateX: x }] }}>
        <Row onLayout={(e) => setW(e.nativeEvent.layout.width)} />
        <Row />
      </Animated.View>
    </View>
  );
}

function CategoryCard({ category, height }: { category: Category; height: number }) {
  return (
    <PressableScale onPress={() => router.navigate({ pathname: "/shop", params: { category: category.slug } })} style={[styles.cat, { height }]} scaleTo={0.97}>
      <SmartImage uri={category.image} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["transparent", "rgba(20,17,16,0.85)"]} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.catTxt}>
        <Text style={styles.catName}>{category.name}</Text>
        {category.tagline ? <Text style={styles.catTag} numberOfLines={2}>{category.tagline}</Text> : null}
      </View>
    </PressableScale>
  );
}

function ClubTeaser({ width }: { width: number }) {
  const { user } = useAuth();
  const cardW = Math.min(width - 40, 420);
  const perks = [
    { icon: "gift" as const, t: "100 pontos ao se cadastrar" },
    { icon: "star" as const, t: "1 ponto a cada R$ 1 em compras" },
    { icon: "check" as const, t: "100 pontos = R$ 5 de desconto" },
  ];
  return (
    <View style={styles.club}>
      <LinearGradient colors={[colors.night2, colors.night]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      <Reveal><SectionHeader light eyebrow="Programa de fidelidade" title="Santo Club" /></Reveal>
      <Reveal delay={80}>
        <Text style={styles.clubLead}>Todo cliente recebe o cartão Santo Club no cadastro. Um único cartão, exclusivo, sem níveis: cada compra vira pontos.</Text>
      </Reveal>
      <Reveal delay={140} style={{ alignItems: "center", paddingHorizontal: 20 }}>
        <MemberCard user={user} width={cardW} />
      </Reveal>
      <View style={styles.clubPerks}>
        {perks.map((p, i) => (
          <Reveal key={p.t} delay={200 + i * 90}>
            <View style={styles.clubPerk}>
              <Icon name={p.icon} size={16} color={colors.gold2} />
              <Text style={styles.clubPerkTxt}>{p.t}</Text>
            </View>
          </Reveal>
        ))}
      </View>
      <Reveal delay={300} style={{ paddingHorizontal: 20, marginTop: 22 }}>
        {user ? (
          <Button title="Ver meu cartão" variant="gold" onPress={() => router.navigate({ pathname: "/profile", params: { tab: "club" } })} />
        ) : (
          <Button title="Quero meu cartão" variant="gold" onPress={() => router.push({ pathname: "/auth", params: { tab: "register" } })} />
        )}
      </Reveal>
    </View>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorTxt}>{message}</Text>
      <Button title="Tentar de novo" variant="outline" small onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  topBar: { position: "absolute", left: 0, right: 0, top: 0, paddingHorizontal: 20, paddingBottom: 10 },
  topBarBg: { backgroundColor: "rgba(245,240,228,0.97)", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  topBarRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 50 },
  searchBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  heroContent: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 22 },
  heroTitle: { fontFamily: fonts.display, fontSize: 58, lineHeight: 60, color: colors.white },
  heroEm: { fontFamily: fonts.displayItalic, color: colors.gold2 },
  heroLead: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 23, color: "rgba(255,255,255,0.88)", marginTop: 14, maxWidth: 440 },
  heroCta: { flexDirection: "row", gap: 10, marginTop: 24, flexWrap: "wrap" },
  marquee: { backgroundColor: colors.night, paddingVertical: 12, overflow: "hidden" },
  marqueeRow: { flexDirection: "row" },
  marqueeItem: { flexDirection: "row", alignItems: "center" },
  marqueeTxt: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1, color: colors.gold2, paddingHorizontal: 14 },
  marqueeStar: { color: colors.gold, fontSize: 10 },
  section: { paddingVertical: 48 },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14, paddingHorizontal: 20 },
  cat: { borderRadius: radius.lg, overflow: "hidden", justifyContent: "flex-end" },
  catTxt: { padding: 16 },
  catName: { fontFamily: fonts.display, fontSize: 25, lineHeight: 27, color: colors.white },
  catTag: { fontFamily: fonts.medium, fontSize: 11.5, color: "rgba(255,255,255,0.82)", marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14, rowGap: 26, paddingHorizontal: 20 },
  editorial: { backgroundColor: colors.night, paddingHorizontal: 22, paddingVertical: 56, overflow: "hidden" },
  editorialMark: { position: "absolute", right: -70, top: -40 },
  editorialTitle: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42, color: colors.cream, marginBottom: 26 },
  editorialEm: { fontFamily: fonts.displayItalic, color: colors.gold2 },
  perk: { flexDirection: "row", gap: 14, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(217,200,164,0.3)" },
  perkIc: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: "rgba(217,200,164,0.4)", alignItems: "center", justifyContent: "center" },
  perkT: { fontFamily: fonts.display, fontSize: 21, color: colors.gold2 },
  perkD: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: "rgba(245,240,228,0.75)", marginTop: 2 },
  club: { paddingVertical: 52, overflow: "hidden" },
  clubLead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: "rgba(245,240,228,0.82)", paddingHorizontal: 20, marginTop: -6, marginBottom: 22 },
  clubPerks: { paddingHorizontal: 20, marginTop: 26, gap: 4 },
  clubPerk: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(217,200,164,0.2)" },
  clubPerkTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.onDark },
  footer: { backgroundColor: colors.night, paddingHorizontal: 22, paddingTop: 44, gap: 14, alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(217,200,164,0.2)" },
  footerTxt: { fontFamily: fonts.body, fontSize: 13, color: "rgba(245,240,228,0.7)", lineHeight: 19, textAlign: "center" },
  footerSmall: { fontFamily: fonts.body, fontSize: 12, color: "rgba(245,240,228,0.45)" },
  errorBox: { marginHorizontal: 20, padding: 18, borderRadius: radius.md, backgroundColor: colors.paper, gap: 12, alignItems: "flex-start" },
  errorTxt: { fontFamily: fonts.medium, color: colors.err },
});
