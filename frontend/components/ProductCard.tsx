import { router } from "expo-router";
import { memo, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { discountPct, money, num, pointsFor, priceOf } from "@/services/format";
import type { Product } from "@/types";
import { AddToCartButton } from "./AddToCartButton";
import { HeartButton } from "./HeartButton";
import { SmartImage } from "./ui";

export const CATEGORY_LABEL: Record<string, string> = {
  oversized: "Oversized",
  camisetas: "Camiseta",
  moletons: "Moletom",
  babylooks: "Babylook",
};

function ProductCardBase({ product, width }: { product: Product; width: number }) {
  const { user } = useAuth();
  const imageRef = useRef<View>(null);
  const price = priceOf(product);
  const pct = discountPct(product);
  const mult = user?.loyalty.rules.points_per_real ?? 1;
  const open = () => router.push(`/product/${product.slug}`);

  return (
    <View style={{ width }}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={product.name}>
        <View ref={imageRef} collapsable={false} style={[styles.media, { height: width * 1.25 }]}>
          <SmartImage uri={product.images?.[0]} style={StyleSheet.absoluteFill} />
          <View style={styles.tags}>
            {product.stock === 0 ? (
              <Text style={[styles.tag, styles.tagOut]}>Esgotado</Text>
            ) : pct > 0 ? (
              <Text style={[styles.tag, styles.tagSale]}>-{pct}%</Text>
            ) : null}
            {product.stock > 0 && product.stock <= 5 && <Text style={[styles.tag, styles.tagLow]}>Últimas {product.stock}</Text>}
          </View>
        </View>
      </Pressable>
      <HeartButton product={product} size={38} style={styles.heart} />
      <AddToCartButton
        product={product}
        imageRef={imageRef}
        needsVariant={(product.sizes?.length ?? 0) > 1}
        variant={product.sizes?.length === 1 ? product.sizes[0].size : null}
        style={[styles.add, { top: width * 1.25 - 50 }]}
      />
      <Pressable onPress={open} style={styles.body}>
        <Text style={styles.cat}>{(CATEGORY_LABEL[product.category_slug] ?? product.category_slug).toUpperCase()}</Text>
        <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{money(price)}</Text>
          {pct > 0 && <Text style={styles.old}>{money(product.price_cents)}</Text>}
        </View>
        {product.points_price ? (
          <Text style={[styles.pts, { fontFamily: fonts.bold }]}>★ ou resgate por {num(product.points_price)} pontos</Text>
        ) : (
          <Text style={styles.pts}>+{pointsFor(price, mult)} pontos Santo Club</Text>
        )}
      </Pressable>
    </View>
  );
}

export const ProductCard = memo(ProductCardBase);

const styles = StyleSheet.create({
  media: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.sand },
  tags: { position: "absolute", top: 10, left: 10, gap: 6, alignItems: "flex-start" },
  tag: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 20, overflow: "hidden" },
  tagSale: { backgroundColor: colors.primary, color: colors.cream },
  tagLow: { backgroundColor: colors.gold, color: colors.white },
  tagOut: { backgroundColor: colors.ink, color: colors.white },
  heart: { position: "absolute", top: 10, right: 10 },
  add: { position: "absolute", left: 10, right: 10 },
  body: { paddingTop: 12, paddingHorizontal: 2, gap: 3 },
  cat: { fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 1.6, color: colors.muted },
  name: { fontFamily: fonts.display, fontSize: 19, lineHeight: 21, color: colors.ink },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 2 },
  price: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  old: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, textDecorationLine: "line-through" },
  pts: { fontFamily: fonts.semibold, fontSize: 11, color: colors.gold },
});
