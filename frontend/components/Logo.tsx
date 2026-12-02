/* Logo oficial da SantoPresentesc — usada sempre na proporção original. */
import { Image } from "expo-image";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, fonts, LOGO } from "@/constants/theme";

interface BrandLogoProps {
  /** Altura em pixels; a largura segue a proporção original da logo. */
  height: number;
  /** "color" = terracota original (fundos claros) · "light" = versão clara para fundos escuros */
  variant?: "color" | "light";
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}

export function BrandLogo({ height, variant = "color", opacity = 1, style }: BrandLogoProps) {
  return (
    <View style={[{ height, width: height * LOGO.ratio, opacity }, style]} accessibilityRole="image" accessibilityLabel="SantoPresentesc">
      <Image
        source={variant === "light" ? LOGO.light : LOGO.color}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        cachePolicy="memory"
      />
    </View>
  );
}

/** Logo + nome da loja, para cabeçalhos. */
export function Wordmark({ light = false, size = 20 }: { light?: boolean; size?: number }) {
  return (
    <View style={styles.row}>
      <BrandLogo height={size * 2.1} variant={light ? "light" : "color"} />
      <Text style={[styles.word, { fontSize: size, color: light ? colors.onDark : colors.ink }]}>
        Santo<Text style={[styles.em, { color: light ? colors.gold2 : colors.primary }]}>Presentesc</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  word: { fontFamily: fonts.display, letterSpacing: 0.2 },
  em: { fontFamily: fonts.displayItalic },
});
