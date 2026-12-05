import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/BackButton";
import { Icon } from "@/components/Icon";
import { Totals } from "@/components/Totals";
import { Button, EmptyState, QtyStepper, Skeleton, SmartImage } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useFx } from "@/contexts/FxContext";
import { useQuote } from "@/hooks/useQuote";
import { money, num } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { CartLine } from "@/types";

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const { user } = useAuth();
  const fx = useFx();
  const { quote, error, couponError, setCouponError, loading } = useQuote();
  const [couponInput, setCouponInput] = useState(cart.options.coupon);

  if (!cart.lines.length) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.cream, paddingTop: insets.top + 14 }}>
        <Header />
        <EmptyState icon="bag" title="Sua sacola está vazia" text="Que tal escolher uma peça que fale da sua fé?" action={{ label: "Ver coleção", onPress: () => router.navigate("/shop") }} />
      </View>
    );
  }

  const removeLine = (line: CartLine) => {
    cart.remove(line.key);
    fx.toast(`${line.name} removido`, { action: { label: "Desfazer", onPress: () => cart.restore(line) } });
  };

  const applyCoupon = () => {
    setCouponError("");
    cart.setOptions({ coupon: couponInput.trim().toUpperCase() });
  };

  const goCheckout = () => {
    if (!user) {
      router.push({ pathname: "/auth", params: { next: "checkout", note: "Entre ou crie sua conta para finalizar a compra." } });
      return;
    }
    router.push("/checkout");
  };

  const lp = user?.loyalty;
  const pointsShort = !!lp && cart.rewardPoints > lp.points;

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 150 }} keyboardShouldPersistTaps="handled">
        <Header count={cart.count} />

        <View style={{ paddingHorizontal: 20 }}>
          {cart.lines.map((l) => <LineRow key={l.key} line={l} onRemove={() => removeLine(l)} />)}

          <FreeShipping subtotal={cart.subtotal} freeFrom={quote?.free_shipping_from_cents ?? 29900} />

          <Text style={styles.label}>CUPOM</Text>
          <View style={styles.couponRow}>
            <TextInput
              value={couponInput}
              onChangeText={setCouponInput}
              placeholder="Ex.: BEMVINDO10"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.couponInput}
              onSubmitEditing={applyCoupon}
              returnKeyType="done"
            />
            <Pressable onPress={applyCoupon} style={styles.couponBtn}>
              <Text style={styles.couponBtnTxt}>{cart.options.coupon ? "Trocar" : "Aplicar"}</Text>
            </Pressable>
          </View>
          {quote?.coupon ? (
            <Text style={[styles.msg, { color: colors.ok }]}>Cupom {quote.coupon.code} aplicado: {quote.coupon.percent_off}% off</Text>
          ) : couponError ? (
            <Text style={[styles.msg, { color: colors.err }]}>{couponError}</Text>
          ) : null}

          <View style={styles.club}>
            {!user ? (
              <>
                <Text style={styles.clubTxt}>Entre na sua conta para <Text style={styles.b}>acumular pontos</Text> e trocá-los por peças da loja.</Text>
                <Button title="Entrar" small variant="outline" onPress={() => router.push("/auth")} style={{ alignSelf: "flex-start", marginTop: 10 }} />
              </>
            ) : (
              <>
                <View style={styles.clubHead}>
                  <Text style={styles.clubTxt}>
                    Santo Club · <Text style={styles.b}>{num(lp!.points)} pontos</Text>
                  </Text>
                  <Pressable onPress={() => router.push("/rewards")} hitSlop={8}>
                    <Text style={styles.clubLink}>Ver resgates</Text>
                  </Pressable>
                </View>
                {cart.rewardPoints > 0 ? (
                  <Text style={[styles.clubTxt, { marginTop: 6, color: cart.rewardPoints > lp!.points ? colors.err : colors.ink }]}>
                    {cart.rewardPoints > lp!.points
                      ? `Os resgates somam ${num(cart.rewardPoints)} pontos — faltam ${num(cart.rewardPoints - lp!.points)}. Remova uma peça resgatada para continuar.`
                      : `Resgates nesta sacola: ${num(cart.rewardPoints)} pontos. Sobram ${num(lp!.points - cart.rewardPoints)}.`}
                  </Text>
                ) : (
                  <Text style={[styles.clubTxt, { marginTop: 6, color: colors.muted }]}>Seus pontos são trocados por peças da loja — nunca por desconto em dinheiro.</Text>
                )}
              </>
            )}
          </View>

          <Totals quote={quote} error={error} />
        </View>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bottomLbl}>Total</Text>
          {quote && !loading ? <Text style={styles.bottomTotal}>{money(quote.total_cents)}</Text> : <Skeleton style={{ height: 24, width: 110, marginTop: 2 }} />}
        </View>
        <Button title="Finalizar compra" onPress={goCheckout} disabled={!quote || pointsShort} style={{ flex: 1.4 }} />
      </View>
    </View>
  );
}

function Header({ count }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: 20, marginBottom: 8 }}>
      <BackButton style={{ marginBottom: 10 }} />
      <Text style={styles.eyebrow}>{count ? `${count} ${count === 1 ? "PEÇA" : "PEÇAS"}` : "SACOLA"}</Text>
      <Text style={styles.title}>Sua sacola</Text>
    </View>
  );
}

function LineRow({ line, onRemove }: { line: CartLine; onRemove: () => void }) {
  const cart = useCart();
  const enter = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);

  const remove = () => {
    if (leaving.current) return;
    leaving.current = true;
    haptic.medium();
    Animated.timing(enter, { toValue: 0, duration: 280, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(onRemove);
  };

  return (
    <Animated.View
      style={[
        styles.line,
        { opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] },
      ]}
    >
      <Pressable onPress={() => router.push(`/product/${line.slug}`)}>
        <SmartImage uri={line.image} style={styles.lineImg} rounded={12} />
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.lineName} numberOfLines={2}>{line.name}</Text>
        {line.variant && <Text style={styles.lineMeta}>Tamanho {line.variant}</Text>}
        {line.reward ? (
          <View style={styles.rewardTag}>
            <Icon name="star" size={11} color={colors.gold} />
            <Text style={styles.rewardTagTxt}>RESGATE · {num(line.points_price ?? 0)} pts cada</Text>
          </View>
        ) : (
          <Text style={styles.lineMeta}>{money(line.price_cents)} cada</Text>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
          {line.stock > 0 ? (
            <QtyStepper
              value={line.qty}
              max={Math.max(1, Math.min(line.stock, 20))}
              onChange={(v) => cart.setQty(line.key, v)}
            />
          ) : (
            <Text style={[styles.lineMeta, { color: colors.err }]}>Esgotado · remova para continuar</Text>
          )}
          <Pressable onPress={remove} hitSlop={10} accessibilityLabel={`Remover ${line.name}`}>
            <Icon name="trash" size={19} color={colors.muted} />
          </Pressable>
        </View>
      </View>
      <Text style={[styles.lineTotal, line.reward && { color: colors.gold }]}>
        {line.reward ? `${num((line.points_price ?? 0) * line.qty)} pts` : money(line.price_cents * line.qty)}
      </Text>
    </Animated.View>
  );
}

function FreeShipping({ subtotal, freeFrom }: { subtotal: number; freeFrom: number }) {
  const w = useRef(new Animated.Value(0)).current;
  const pct = Math.min(100, (subtotal / freeFrom) * 100);
  const missing = Math.max(0, freeFrom - subtotal);
  useEffect(() => {
    Animated.timing(w, { toValue: pct, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct, w]);
  return (
    <View style={styles.ship}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="truck" size={18} color={colors.primary} />
        <Text style={styles.shipTxt}>
          {missing > 0 ? <>Faltam <Text style={styles.b}>{money(missing)}</Text> para o frete grátis</> : <>Você ganhou <Text style={styles.b}>frete grátis</Text> na entrega padrão</>}
        </Text>
      </View>
      <View style={styles.shipTrack}>
        <Animated.View style={[styles.shipFill, { width: w.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] }) }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold },
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: colors.ink },
  b: { fontFamily: fonts.bold },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 2, color: colors.muted, marginTop: 22, marginBottom: 10 },
  line: { flexDirection: "row", gap: 14, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  lineImg: { width: 84, height: 104 },
  lineName: { fontFamily: fonts.display, fontSize: 19, lineHeight: 21, color: colors.ink },
  lineMeta: { fontFamily: fonts.body, fontSize: 12.5, color: colors.muted },
  lineTotal: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  ship: { backgroundColor: colors.sand, borderRadius: radius.md, padding: 14, marginTop: 18 },
  shipTxt: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink, flex: 1 },
  shipTrack: { height: 6, borderRadius: 6, backgroundColor: "rgba(0,0,0,0.08)", marginTop: 10, overflow: "hidden" },
  shipFill: { height: "100%", borderRadius: 6, backgroundColor: colors.primary },
  couponRow: { flexDirection: "row", gap: 8 },
  couponInput: {
    flex: 1, height: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper,
    paddingHorizontal: 18, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, letterSpacing: 1,
  },
  couponBtn: { height: 48, paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: colors.ink, justifyContent: "center" },
  couponBtnTxt: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: colors.cream, textTransform: "uppercase" },
  msg: { fontFamily: fonts.medium, fontSize: 12.5, marginTop: 8, marginLeft: 4 },
  club: { marginTop: 18, padding: 16, borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: colors.gold, backgroundColor: "rgba(168,132,79,0.06)" },
  clubHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  clubTxt: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.ink, lineHeight: 19, flexShrink: 1 },
  clubLink: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: colors.primary, textTransform: "uppercase" },
  rewardTag: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, backgroundColor: "rgba(168,132,79,0.12)", marginTop: 2 },
  rewardTagTxt: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 0.8, color: colors.gold },
  totals: { marginTop: 22, gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  rowTxt: { fontFamily: fonts.medium, fontSize: 14 },
  grand: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 10, marginTop: 4 },
  grandTxt: { fontFamily: fonts.bold, fontSize: 19, color: colors.ink },
  bottom: {
    position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 14,
    paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.paper, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line,
  },
  bottomLbl: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  bottomTotal: { fontFamily: fonts.bold, fontSize: 21, color: colors.ink },
});
