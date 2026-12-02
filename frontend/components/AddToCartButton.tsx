/* Botão "Adicionar à sacola": dispara o voo até a sacola e vira ✓. */
import { router } from "expo-router";
import { useRef, useState, type RefObject } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, fonts, radius, shadow, FILL } from "@/constants/theme";
import { useCart } from "@/contexts/CartContext";
import { useFx } from "@/contexts/FxContext";
import { haptic } from "@/services/haptics";
import type { Product } from "@/types";
import { Icon } from "./Icon";

interface Props {
  product: Product;
  /** View da foto que vai "voar" até a sacola */
  imageRef: RefObject<View | null>;
  variant?: string | null;
  qty?: number;
  /** Quando o produto exige tamanho e nenhum foi escolhido */
  needsVariant?: boolean;
  onMissingVariant?: () => void;
  big?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AddToCartButton({ product, imageRef, variant = null, qty = 1, needsVariant, onMissingVariant, big, style }: Props) {
  const cart = useCart();
  const fx = useFx();
  const [added, setAdded] = useState(false);
  const flip = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const out = product.stock === 0;

  const onPress = () => {
    if (out) return;
    if (needsVariant) {
      if (onMissingVariant) onMissingVariant();
      else router.push(`/product/${product.slug}`);
      return;
    }
    const res = cart.add(product, variant, qty);
    if (!res.ok) {
      haptic.error();
      fx.toast(`Você já tem todo o estoque de ${product.name} na sacola`, { type: "err" });
      return;
    }
    setAdded(true);
    Animated.timing(flip, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start();
    setTimeout(() => {
      Animated.timing(flip, { toValue: 0, duration: 280, useNativeDriver: true }).start(() => setAdded(false));
    }, 1500);

    const finish = () =>
      fx.toast(`${product.name}${variant ? ` (${variant})` : ""} foi para a sacola`, {
        image: product.images?.[0],
        action: { label: "Ver sacola", onPress: () => router.navigate("/cart") },
      });
    if (imageRef.current) {
      imageRef.current.measureInWindow((x, y, width, height) => {
        fx.flyToCart(product.images?.[0], { x, y, width, height }).then(finish);
      });
    } else {
      haptic.success();
      finish();
    }
  };

  const label = out ? "Esgotado" : needsVariant ? "Escolher tamanho" : "Adicionar à sacola";
  return (
    <Pressable
      onPress={onPress}
      disabled={out}
      onPressIn={() => Animated.spring(press, { toValue: 0.95, useNativeDriver: true }).start()}
      onPressOut={() => Animated.spring(press, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={style}
    >
      <Animated.View
        style={[
          styles.btn,
          big && styles.big,
          out && { opacity: 0.6 },
          added && { backgroundColor: colors.ok },
          { transform: [{ scale: press }] },
        ]}
      >
        <Animated.View
          style={[
            styles.layer,
            {
              opacity: flip.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
              transform: [{ translateY: flip.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) }],
            },
          ]}
        >
          <Text style={[styles.txt, big && styles.bigTxt]} numberOfLines={1}>{label}</Text>
        </Animated.View>
        <Animated.View
          style={[
            styles.layer,
            {
              opacity: flip,
              transform: [
                { translateY: flip.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
                { scale: flip.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
              ],
            },
          ]}
        >
          <Icon name="check" size={22} color={colors.white} strokeWidth={2.6} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 40, borderRadius: radius.pill, backgroundColor: colors.paper, overflow: "hidden",
    alignItems: "center", justifyContent: "center", ...shadow, shadowOpacity: 0.12,
  },
  big: { height: 54, backgroundColor: colors.primary, shadowOpacity: 0.25 },
  layer: { ...FILL, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  txt: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: colors.ink },
  bigTxt: { color: colors.cream, fontSize: 13, letterSpacing: 1.4 },
});
