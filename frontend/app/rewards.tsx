/* Vitrine de resgates do Santo Club: peças que podem ser trocadas por pontos. */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { ProductCard } from "@/components/ProductCard";
import { Button, EmptyState, Skeleton } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { api } from "@/services/api";
import { num } from "@/services/format";
import type { Product } from "@/types";

export default function RewardsScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const cart = useCart();
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api.rewards().then(setItems).catch((e) => setError(e?.message ?? "Erro ao carregar"));
  };
  useEffect(load, []);

  const inner = Math.min(width, 1100) - 40;
  const cols = inner > 860 ? 4 : inner > 560 ? 3 : 2;
  const cardW = (inner - (cols - 1) * 14) / cols;
  const balance = user ? user.loyalty.points - cart.rewardPoints : 0;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/profile"));

  return (
    <ScrollView style={{ backgroundColor: colors.cream }} contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 60, alignItems: "center" }}>
      <View style={{ width: inner }}>
        <Pressable onPress={back} hitSlop={10} style={styles.back}>
          <Icon name="chevron-left" size={20} />
          <Text style={styles.backTxt}>Voltar</Text>
        </Pressable>
        <Text style={styles.eyebrow}>SANTO CLUB</Text>
        <Text style={styles.title}>Troque pontos por peças</Text>
        <Text style={styles.lead}>
          Seus pontos viram roupa, não desconto. Escolha a peça, o tamanho e toque em “Resgatar”. Você paga apenas o frete — e ele sai grátis quando o pedido atinge o valor mínimo.
        </Text>

        <View style={styles.balance}>
          {user ? (
            <>
              <Text style={styles.balLbl}>Disponível para resgate</Text>
              <Text style={styles.balVal}>{num(Math.max(0, balance))} <Text style={styles.balUnit}>pontos</Text></Text>
              {cart.rewardPoints > 0 && <Text style={styles.balNote}>{num(cart.rewardPoints)} pontos já reservados em resgates na sacola</Text>}
            </>
          ) : (
            <>
              <Text style={styles.balLbl}>Você ainda não tem cartão</Text>
              <Button title="Criar conta · ganhar pontos" variant="gold" small onPress={() => router.push({ pathname: "/auth", params: { tab: "register" } })} style={{ alignSelf: "flex-start", marginTop: 10 }} />
            </>
          )}
        </View>

        {error ? (
          <View style={{ alignItems: "center", marginTop: 30 }}>
            <Text style={styles.err}>{error}</Text>
            <Button title="Tentar de novo" variant="outline" small onPress={load} style={{ marginTop: 12 }} />
          </View>
        ) : !items ? (
          <View style={styles.grid}>
            {Array.from({ length: cols * 2 }).map((_, i) => <Skeleton key={i} style={{ width: cardW, height: cardW * 1.6, borderRadius: radius.md }} />)}
          </View>
        ) : items.length === 0 ? (
          <EmptyState icon="gift" title="Nenhum resgate disponível agora" text="Novas peças entram na vitrine de resgates com frequência." />
        ) : (
          <View style={styles.grid}>
            {items.map((p) => <ProductCard key={p.id} product={p} width={cardW} />)}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 14 },
  backTxt: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold },
  title: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46, color: colors.ink },
  lead: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 22, color: colors.muted, marginTop: 8, maxWidth: 620 },
  balance: { marginTop: 20, padding: 18, borderRadius: radius.md, backgroundColor: colors.night },
  balLbl: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1.5, color: colors.gold2, textTransform: "uppercase" },
  balVal: { fontFamily: fonts.display, fontSize: 36, color: colors.cream, marginTop: 4 },
  balUnit: { fontFamily: fonts.medium, fontSize: 14, color: colors.gold2 },
  balNote: { fontFamily: fonts.medium, fontSize: 12, color: "rgba(245,245,239,0.65)", marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 24 },
  err: { fontFamily: fonts.medium, color: colors.err },
});
