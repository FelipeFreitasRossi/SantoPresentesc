/* Barra de navegação inferior com indicador animado e contador da sacola que pulsa. */
import { router, usePathname } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts } from "@/constants/theme";
import { useCart } from "@/contexts/CartContext";
import { useFavorites } from "@/contexts/FavoritesContext";
import { useFx } from "@/contexts/FxContext";
import { haptic } from "@/services/haptics";
import { Icon, type IconName } from "./Icon";

/*
 * A barra não depende das props internas do navegador de abas (que mudam entre versões do
 * Expo Router / React Navigation): a aba ativa vem do endereço atual e a troca usa o router.
 */
const TABS: { name: string; href: string; label: string; icon: IconName }[] = [
  { name: "index", href: "/", label: "Início", icon: "home" },
  { name: "shop", href: "/shop", label: "Loja", icon: "grid" },
  { name: "favorites", href: "/favorites", label: "Favoritos", icon: "heart" },
  { name: "cart", href: "/cart", label: "Sacola", icon: "bag" },
  { name: "profile", href: "/profile", label: "Perfil", icon: "user" },
];

function activeTab(pathname: string): number {
  const i = TABS.findIndex((t) => t.href !== "/" && (pathname === t.href || pathname.startsWith(t.href + "/")));
  return i >= 0 ? i : 0;
}

export function TabBar(_props: unknown) {
  const insets = useSafeAreaInsets();
  const { count } = useCart();
  const { items: favs } = useFavorites();
  const fx = useFx();
  const [width, setWidth] = useState(0);
  const indicator = useRef(new Animated.Value(0)).current;
  const cartBounce = useRef(new Animated.Value(0)).current;
  const favBounce = useRef(new Animated.Value(0)).current;
  const cartRef = useRef<View>(null);
  const pathname = usePathname() || "/";
  const tabW = width / TABS.length;
  const activeIdx = activeTab(pathname);

  useEffect(() => {
    Animated.spring(indicator, { toValue: Math.max(0, activeIdx), friction: 8, tension: 90, useNativeDriver: true }).start();
  }, [activeIdx, indicator]);

  const bounce = (v: Animated.Value) => {
    v.setValue(0);
    Animated.spring(v, { toValue: 1, friction: 3, tension: 140, useNativeDriver: true }).start();
  };
  useEffect(() => {
    if (fx.cartPulse) bounce(cartBounce);
  }, [fx.cartPulse, cartBounce]);
  useEffect(() => {
    if (fx.favPulse) bounce(favBounce);
  }, [fx.favPulse, favBounce]);

  const measureCart = () => {
    setTimeout(() => cartRef.current?.measureInWindow((x, y, w, h) => fx.setCartTarget({ x, y, width: w, height: h })), 50);
  };

  const bounceStyle = (v: Animated.Value) => ({
    transform: [
      { scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.35, 1] }) },
      { rotate: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ["0deg", "-14deg", "10deg", "-4deg", "0deg"] }) },
    ],
  });

  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        measureCart();
      }}
    >
      {width > 0 && (
        <Animated.View
          style={[
            styles.indicator,
            { width: 26, left: tabW / 2 - 13, transform: [{ translateX: Animated.multiply(indicator, tabW) }] },
          ]}
        />
      )}
      {TABS.map((meta, i) => {
        const route = meta;
        const focused = i === activeIdx;
        const color = focused ? colors.primary : colors.muted;
        const badge = route.name === "cart" ? count : route.name === "favorites" ? favs.length : 0;
        const anim = route.name === "cart" ? cartBounce : route.name === "favorites" ? favBounce : null;
        const onPress = () => {
          haptic.select();
          if (!focused) router.navigate(meta.href as any);
        };
        return (
          <Pressable key={meta.name} onPress={onPress} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={meta.label}>
            <Animated.View ref={route.name === "cart" ? cartRef : undefined} collapsable={false} style={anim ? bounceStyle(anim) : undefined}>
              <Icon name={meta.icon} size={23} color={color} fill={focused && meta.icon === "heart" ? colors.primary : "none"} strokeWidth={focused ? 2 : 1.6} />
              {badge > 0 && (
                <Animated.View style={[styles.badge, anim ? { transform: [{ scale: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.6, 1] }) }] } : null]}>
                  <Text style={styles.badgeTxt}>{badge > 99 ? "99+" : badge}</Text>
                </Animated.View>
              )}
            </Animated.View>
            <Text style={[styles.label, { color }, focused && { fontFamily: fonts.bold }]}>{meta.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row", backgroundColor: colors.paper, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line,
    ...Platform.select({ ios: { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: -4 } }, default: { elevation: 12 } }),
  },
  indicator: { position: "absolute", top: 0, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: colors.primary },
  tab: { flex: 1, alignItems: "center", gap: 3 },
  label: { fontFamily: fonts.medium, fontSize: 10.5 },
  badge: {
    position: "absolute", top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.gold, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.paper,
  },
  badgeTxt: { fontFamily: fonts.bold, fontSize: 9.5, color: colors.white },
});
