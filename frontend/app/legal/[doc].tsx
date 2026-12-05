import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { Reveal } from "@/components/Reveal";
import { colors, fonts } from "@/constants/theme";
import { LEGAL } from "@/constants/legal";

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const insets = useSafeAreaInsets();
  const content = LEGAL[String(doc)] ?? LEGAL.termos;

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={styles.back} hitSlop={8} accessibilityLabel="Voltar">
          <Icon name="chevron-left" size={22} />
        </Pressable>
        <Text style={styles.topTitle}>{content.title}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={styles.eyebrow}>SANTOPRESENTESC</Text>
        <Text style={styles.title}>{content.title}</Text>
        {content.sections.map((s, i) => (
          <Reveal key={s.heading} delay={Math.min(i, 4) * 60}>
            <Text style={styles.h}>{s.heading}</Text>
            <Text style={styles.p}>{s.body}</Text>
          </Reveal>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  topTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  body: { padding: 22, maxWidth: 720, width: "100%", alignSelf: "center" },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold },
  title: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42, color: colors.ink, marginBottom: 10 },
  h: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink, marginTop: 20, marginBottom: 6 },
  p: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 22, color: "#4A423D" },
});
