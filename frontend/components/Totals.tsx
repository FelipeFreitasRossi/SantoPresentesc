import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { money, num } from "@/services/format";
import type { Quote } from "@/types";
import { Skeleton } from "./ui";

export function Totals({ quote, error }: { quote: Quote | null; error?: string }) {
  if (error) return <Text style={[styles.msg, { color: colors.err, marginTop: 18 }]}>{error}</Text>;
  if (!quote) return <Skeleton style={{ height: 120, marginTop: 18, borderRadius: radius.md }} />;
  return (
    <View style={styles.totals}>
      <Row label="Subtotal" value={money(quote.subtotal_cents)} />
      {quote.coupon_discount_cents > 0 && <Row label={`Cupom ${quote.coupon?.code ?? ""}`} value={`−${money(quote.coupon_discount_cents)}`} green />}
      {quote.reward_points > 0 && <Row label="Resgate Santo Club" value={`${num(quote.reward_points)} pontos`} gold />}
      {quote.shipping_pending ? (
        <Row label="Frete" value="calculado no checkout" />
      ) : (
        <Row label={`Frete · ${quote.shipping?.name ?? ""}`} value={quote.shipping_cents ? money(quote.shipping_cents) : "Grátis"} green={!quote.shipping_cents} />
      )}
      <View style={styles.grand}>
        <Text style={styles.grandTxt}>Total</Text>
        <Text style={styles.grandTxt}>{money(quote.total_cents)}</Text>
      </View>
      <Row label="Você vai ganhar" value={`+${num(quote.points_to_earn)} pontos`} gold />
    </View>
  );
}

function Row({ label, value, green, gold }: { label: string; value: string; green?: boolean; gold?: boolean }) {
  const c = green ? colors.ok : gold ? colors.gold : colors.ink;
  return (
    <View style={styles.row}>
      <Text style={[styles.rowTxt, { color: c }]}>{label}</Text>
      <Text style={[styles.rowTxt, { color: c }, (green || gold) && { fontFamily: fonts.semibold }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  msg: { fontFamily: fonts.medium, fontSize: 12.5, marginLeft: 4 },
  totals: { marginTop: 22, gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  rowTxt: { fontFamily: fonts.medium, fontSize: 14 },
  grand: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 10, marginTop: 4 },
  grandTxt: { fontFamily: fonts.bold, fontSize: 19, color: colors.ink },
});
