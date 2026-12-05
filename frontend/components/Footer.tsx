/* Rodapé da loja: marca, navegação, atendimento, pagamento seguro e redes. */
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { COMPANY } from "@/constants/legal";
import { colors, fonts, radius } from "@/constants/theme";
import type { Category } from "@/types";
import { Icon, type IconName } from "./Icon";
import { BrandLogo } from "./Logo";

const FALLBACK_CATS = [
  { slug: "oversized", name: "Oversized" },
  { slug: "camisetas", name: "Camisetas Estampadas" },
  { slug: "moletons", name: "Moletons" },
  { slug: "babylooks", name: "Babylooks" },
];

const filled = (v: string) => !!v && !v.startsWith("[");

export function Footer({ categories, onTop }: { categories?: Category[] | null; onTop?: () => void }) {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const cats = categories?.length ? categories : FALLBACK_CATS;

  const contact: { icon: IconName; label: string; onPress: () => void }[] = [];
  if (COMPANY.whatsapp) contact.push({ icon: "whatsapp", label: "WhatsApp", onPress: () => Linking.openURL(`https://wa.me/${COMPANY.whatsapp}`) });
  if (filled(COMPANY.email)) contact.push({ icon: "mail", label: COMPANY.email, onPress: () => Linking.openURL(`mailto:${COMPANY.email}`) });

  return (
    <View style={styles.wrap}>
      {/* Faixa de selos */}
      <View style={[styles.seals, wide && { flexDirection: "row" }]}>
        {([
          ["truck", "Frete grátis", "acima do valor mínimo"],
          ["refresh", "Troca fácil", "em até 7 dias"],
          ["gift", "Santo Club", "pontos viram peças"],
          ["lock", "Compra segura", "Mercado Pago"],
        ] as [IconName, string, string][]).map(([i, t, d]) => (
          <View key={t} style={[styles.seal, wide && { flex: 1 }]}>
            <View style={styles.sealIcon}><Icon name={i} size={18} color={colors.gold2} /></View>
            <View>
              <Text style={styles.sealT}>{t}</Text>
              <Text style={styles.sealD}>{d}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={[styles.main, wide && styles.mainWide]}>
        <View style={[styles.brandCol, wide && { flex: 1.3, alignItems: "flex-start" }]}>
          <BrandLogo height={wide ? 110 : 96} variant="light" />
          <Text style={[styles.tagline, wide && { textAlign: "left" }]}>
            Moda católica com propósito. Peças que anunciam a fé com beleza, feitas para o dia a dia.
          </Text>
          {!!COMPANY.instagram && (
            <Pressable onPress={() => Linking.openURL(`https://instagram.com/${COMPANY.instagram}`)} style={styles.social} accessibilityLabel="Instagram">
              <Icon name="instagram" size={18} color={colors.cream} />
              <Text style={styles.socialTxt}>@{COMPANY.instagram}</Text>
            </Pressable>
          )}
        </View>

        <View style={[styles.cols, wide && { flex: 2.4 }]}>
          <Col title="Loja">
            {cats.map((c) => (
              <FLink key={c.slug} label={c.name} onPress={() => router.navigate({ pathname: "/shop", params: { category: c.slug, t: String(Date.now()) } })} />
            ))}
            <FLink label="Resgates Santo Club" onPress={() => router.push("/rewards")} />
          </Col>
          <Col title="Atendimento">
            <FLink label="Minha conta" onPress={() => router.navigate("/profile")} />
            <FLink label="Meus pedidos" onPress={() => router.navigate({ pathname: "/profile", params: { tab: "orders" } })} />
            <FLink label="Trocas e devoluções" onPress={() => router.push("/legal/trocas")} />
            {contact.map((c) => <FLink key={c.label} label={c.label} icon={c.icon} onPress={c.onPress} />)}
          </Col>
          <Col title="Pagamento">
            <View style={styles.payRow}>
              <View style={styles.payChip}><Icon name="pix" size={14} color={colors.gold2} /><Text style={styles.payTxt}>Pix</Text></View>
              <View style={styles.payChip}><Icon name="card" size={14} color={colors.gold2} /><Text style={styles.payTxt}>Cartão</Text></View>
            </View>
            <View style={styles.secure}>
              <Icon name="lock" size={13} color={colors.gold2} />
              <Text style={styles.secureTxt}>Pagamento processado pelo Mercado Pago. Não guardamos dados do seu cartão.</Text>
            </View>
          </Col>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={[styles.bottom, wide && { flexDirection: "row", justifyContent: "space-between" }]}>
        <View style={styles.legalRow}>
          {[["termos", "Termos de uso"], ["privacidade", "Privacidade"], ["trocas", "Trocas"]].map(([k, l]) => (
            <Pressable key={k} onPress={() => router.push(`/legal/${k}`)} hitSlop={6}>
              <Text style={styles.legal}>{l}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.copy}>
          © {new Date().getFullYear()} SantoPresentesc{filled(COMPANY.cnpj) ? ` · CNPJ ${COMPANY.cnpj}` : ""}
        </Text>
      </View>

      {onTop && (
        <Pressable onPress={onTop} style={styles.top} accessibilityLabel="Voltar ao topo" hitSlop={8}>
          <Icon name="arrow-up" size={16} color={colors.night} strokeWidth={2.2} />
          <Text style={styles.topTxt}>Voltar ao topo</Text>
        </Pressable>
      )}
      <Text style={styles.faith}>“Tudo para a maior glória de Deus.”</Text>
    </View>
  );
}

function Col({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.col}>
      <Text style={styles.colT}>{title.toUpperCase()}</Text>
      <View style={{ gap: 10 }}>{children}</View>
    </View>
  );
}

function FLink({ label, onPress, icon }: { label: string; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
      {icon && <Icon name={icon} size={14} color={colors.gold2} />}
      <Text style={styles.linkTxt} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const soft = "rgba(245,245,239,0.68)";
const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.night, paddingHorizontal: 22, paddingTop: 30, paddingBottom: 34, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(217,200,164,0.25)" },
  seals: { gap: 12, paddingBottom: 28, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(217,200,164,0.18)" },
  seal: { flexDirection: "row", alignItems: "center", gap: 12 },
  sealIcon: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: "rgba(217,200,164,0.35)", alignItems: "center", justifyContent: "center" },
  sealT: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.cream },
  sealD: { fontFamily: fonts.body, fontSize: 12, color: soft },
  main: { paddingTop: 30, gap: 30 },
  mainWide: { flexDirection: "row", gap: 40 },
  brandCol: { alignItems: "center", gap: 14 },
  tagline: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 20, color: soft, textAlign: "center", maxWidth: 320 },
  social: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(245,245,239,0.25)" },
  socialTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.cream },
  cols: { flexDirection: "row", flexWrap: "wrap", gap: 28 },
  col: { minWidth: 140, flex: 1 },
  colT: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 2.5, color: colors.gold, marginBottom: 14 },
  link: { flexDirection: "row", alignItems: "center", gap: 7 },
  linkTxt: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.cream },
  payRow: { flexDirection: "row", gap: 8 },
  payChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: "rgba(245,245,239,0.07)", borderWidth: 1, borderColor: "rgba(217,200,164,0.22)" },
  payTxt: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.cream },
  secure: { flexDirection: "row", gap: 7, alignItems: "flex-start", maxWidth: 240 },
  secureTxt: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: soft, flex: 1 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(217,200,164,0.18)", marginTop: 30, marginBottom: 18 },
  bottom: { gap: 12, alignItems: "center" },
  legalRow: { flexDirection: "row", gap: 18, flexWrap: "wrap", justifyContent: "center" },
  legal: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.gold2 },
  copy: { fontFamily: fonts.body, fontSize: 12, color: "rgba(245,245,239,0.45)", textAlign: "center" },
  top: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, marginTop: 22, paddingHorizontal: 16, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.gold2 },
  topTxt: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: colors.night, textTransform: "uppercase" },
  faith: { fontFamily: fonts.display, fontSize: 15, color: "rgba(217,200,164,0.55)", textAlign: "center", marginTop: 18, fontStyle: "italic" },
});
