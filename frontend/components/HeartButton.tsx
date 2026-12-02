/* Botão de curtir: coração pulsa, anel se expande e partículas explodem. */
import { useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, shadow, FILL } from "@/constants/theme";
import { useFavorites } from "@/contexts/FavoritesContext";
import { useFx } from "@/contexts/FxContext";
import { haptic } from "@/services/haptics";
import type { Product } from "@/types";
import { Icon } from "./Icon";

const PARTICLES = 12;
const PCOLORS = [colors.primary, colors.gold, colors.gold2, colors.primaryLight];
const FLOAT = [{ x: -14, d: 0 }, { x: 4, d: 90 }, { x: 16, d: 170 }];

export function HeartButton({ product, size = 42, style, bordered }: { product: Product; size?: number; style?: StyleProp<ViewStyle>; bordered?: boolean }) {
  const { isFav, toggle } = useFavorites();
  const { toast, pulseFav } = useFx();
  const liked = isFav(product.id);
  const scale = useRef(new Animated.Value(1)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const float = useRef(FLOAT.map(() => new Animated.Value(0))).current;

  const play = () => {
    scale.setValue(0.6);
    ring.setValue(0);
    burst.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 3, tension: 160, useNativeDriver: true }),
      Animated.timing(ring, { toValue: 1, duration: 550, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(burst, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ...float.map((v, i) => {
        v.setValue(0);
        return Animated.timing(v, { toValue: 1, duration: 900, delay: FLOAT[i].d, easing: Easing.out(Easing.quad), useNativeDriver: true });
      }),
    ]).start();
  };

  const onPress = async () => {
    const willLike = !liked;
    if (willLike) {
      play();
      haptic.medium();
    } else {
      haptic.light();
      Animated.sequence([
        Animated.timing(scale, { toValue: 0.75, duration: 90, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }),
      ]).start();
    }
    try {
      const now = await toggle(product);
      if (now) {
        pulseFav();
        toast(`${product.name} nos seus favoritos`, { image: product.images?.[0] });
      } else toast("Removido dos favoritos");
    } catch (e: any) {
      toast(e?.message ?? "Não foi possível salvar", { type: "err" });
    }
  };

  const icon = Math.round(size * 0.48);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={liked ? "Remover dos favoritos" : "Adicionar aos favoritos"}
      style={[{ width: size, height: size }, style]}
    >
      <View style={[styles.bg, { borderRadius: size / 2 }, bordered && styles.bordered]} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          { borderRadius: size / 2 },
          {
            opacity: ring.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.8] }) }],
          },
        ]}
      />
      {Array.from({ length: PARTICLES }).map((_, i) => {
        const ang = (Math.PI * 2 * i) / PARTICLES;
        const dist = size * (0.85 + (i % 3) * 0.18);
        const d = 4 + (i % 3) * 2;
        return (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[
              styles.particle,
              {
                width: d, height: d, borderRadius: d / 2, backgroundColor: PCOLORS[i % PCOLORS.length],
                left: size / 2 - d / 2, top: size / 2 - d / 2,
                opacity: burst.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(ang) * dist] }) },
                  { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(ang) * dist] }) },
                  { scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] }) },
                ],
              },
            ]}
          />
        );
      })}
      {/* coraçõezinhos que sobem ao favoritar */}
      {FLOAT.map((f, i) => (
        <Animated.View
          key={`f${i}`}
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.center,
            {
              opacity: float[i].interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.8, 0] }),
              transform: [
                { translateX: float[i].interpolate({ inputRange: [0, 1], outputRange: [0, f.x] }) },
                { translateY: float[i].interpolate({ inputRange: [0, 1], outputRange: [0, -size * 1.4] }) },
                { scale: float[i].interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 0.9, 0.6] }) },
              ],
            },
          ]}
        >
          <Icon name="heart" size={Math.round(size * 0.3)} color={colors.primary} fill={colors.primary} />
        </Animated.View>
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, { transform: [{ scale }] }]}>
        <Icon name="heart" size={icon} color={colors.primary} fill={liked ? colors.primary : "none"} strokeWidth={1.9} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bg: { ...FILL, backgroundColor: "rgba(252,252,248,0.94)", ...shadow, shadowOpacity: 0.12 },
  bordered: { borderWidth: 1, borderColor: colors.line, shadowOpacity: 0, elevation: 0 },
  ring: { ...FILL, borderWidth: 2, borderColor: colors.primary },
  particle: { position: "absolute" },
  center: { alignItems: "center", justifyContent: "center" },
});
