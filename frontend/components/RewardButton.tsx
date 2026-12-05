/* "Resgatar com pontos" — troca pontos do Santo Club pela peça (nunca por desconto). */
import { router } from "expo-router";
import { useRef, type RefObject } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useFx } from "@/contexts/FxContext";
import { num } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { Product } from "@/types";
import { Icon } from "./Icon";

interface Props {
  product: Product;
  imageRef: RefObject<View | null>;
  variant: string | null;
  needsVariant: boolean;
  onMissingVariant: () => void;
}

export function RewardButton({ product, imageRef, variant, needsVariant, onMissingVariant }: Props) {
  const { user } = useAuth();
  const cart = useCart();
  const fx = useFx();
  const press = useRef(new Animated.Value(1)).current;
  const cost = product.points_price ?? 0;
  if (!cost) return null;

  const balance = user?.loyalty.points ?? 0;
  const available = balance - cart.rewardPoints;
  const short = Math.max(0, cost - available);
  const out = product.stock === 0;

  const onPress = () => {
    if (out) return;
    if (!user) {
      router.push({ pathname: "/auth", params: { note: "Entre na sua conta para resgatar peças com seus pontos." } });
      return;
    }
    if (needsVariant) return onMissingVariant();
    if (short > 0) {
      haptic.error();
      fx.toast(`Faltam ${num(short)} pontos para este resgate`, { type: "err" });
      return;
    }
    const res = cart.add(product, variant, 1, true);
    if (!res.ok) {
      haptic.error();
      fx.toast(`Sem estoque disponível de ${product.name}${variant ? ` (${variant})` : ""}`, { type: "err" });
      return;
    }
    const finish = () =>
      fx.toast(`Resgate adicionado: ${product.name} por ${num(cost)} pontos`, {
        image: product.images?.[0],
        action: { label: "Ver sacola", onPress: () => router.navigate("/cart") },
      });
    if (imageRef.current) {
      imageRef.current.measureInWindow((x, y, width, height) => fx.flyToCart(product.images?.[0], { x, y, width, height }).then(finish));
    } else finish();
  };

  const sub = !user
    ? "Entre para usar seus pontos"
    : short > 0
      ? `Você tem ${num(Math.max(0, available))} · faltam ${num(short)}`
      : `Você tem ${num(available)} pontos disponíveis`;

  return (
    <Pressable
      onPress={onPress}
      disabled={out}
      onPressIn={() => Animated.spring(press, { toValue: 0.97, useNativeDriver: true }).start()}
      onPressOut={() => Animated.spring(press, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
      accessibilityRole="button"
      accessibilityLabel={`Resgatar por ${cost} pontos`}
    >
      <Animated.View style={[styles.box, { transform: [{ scale: press }] }, (short > 0 || out) && { opacity: 0.75 }]}>
        <View style={styles.icon}><Icon name="star" size={18} color={colors.night} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Resgatar por {num(cost)} pontos</Text>
          <Text style={styles.sub}>{sub}</Text>
        </View>
        <Icon name="chevron-right" size={18} color={colors.gold2} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.md,
    backgroundColor: colors.night, borderWidth: 1, borderColor: "rgba(217,200,164,0.35)",
  },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.gold2, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.bold, fontSize: 14, color: colors.gold2, letterSpacing: 0.3 },
  sub: { fontFamily: fonts.medium, fontSize: 12, color: "rgba(245,245,239,0.7)", marginTop: 2 },
});
