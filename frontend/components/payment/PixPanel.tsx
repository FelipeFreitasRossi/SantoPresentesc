/* Pix dentro do app: QR Code + "copia e cola" + contagem regressiva. A confirmação vem do servidor. */
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { api, ApiError } from "@/services/api";
import { money } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { Order, PixCharge } from "@/types";

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export function PixPanel({ order, onPaid }: { order: Order; onPaid: () => void }) {
  const [pix, setPix] = useState<PixCharge | null>(order.pix ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [left, setLeft] = useState(0);
  const started = useRef(false);

  const generate = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await api.payPix(order.id);
      if (r.status === "approved") return onPaid();
      if (r.pix) setPix(r.pix);
    } catch (e) {
      const err = e as ApiError;
      setError(
        err.status === 503
          ? "O Pix ainda não foi ativado pela loja. Seu pedido está reservado; a loja vai entrar em contato."
          : err.message ?? "Não foi possível gerar o Pix.",
      );
    } finally {
      setLoading(false);
    }
  }, [order.id, onPaid]);

  // Gera o Pix ao abrir (ou reaproveita o que ainda vale)
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const valid = order.pix && new Date(order.pix.expires_at).getTime() - Date.now() > 60_000;
    if (!valid) generate();
  }, [order.pix, generate]);

  // Contagem regressiva
  useEffect(() => {
    if (!pix) return;
    const tick = () => setLeft(new Date(pix.expires_at).getTime() - Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [pix]);

  const expired = !!pix && left <= 0;

  const copy = async () => {
    if (!pix) return;
    try {
      await Clipboard.setStringAsync(pix.qr_code);
      haptic.success();
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Não foi possível copiar. Selecione o código e copie manualmente.");
    }
  };

  if (!pix) {
    return (
      <View style={styles.box}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.muted}>Gerando seu Pix…</Text>
          </View>
        ) : (
          <>
            {!!error && <Text style={styles.err}>{error}</Text>}
            <Button title="Gerar Pix" onPress={generate} style={{ marginTop: 12 }} />
          </>
        )}
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <View style={styles.amountRow}>
        <Text style={styles.amountLbl}>Valor</Text>
        <Text style={styles.amount}>{money(order.total_cents)}</Text>
      </View>

      <View style={[styles.qrWrap, expired && { opacity: 0.25 }]}>
        {pix.qr_code_base64 ? (
          <Image source={{ uri: `data:image/png;base64,${pix.qr_code_base64}` }} style={styles.qr} contentFit="contain" accessibilityLabel="QR Code do Pix" />
        ) : (
          <Icon name="pix" size={80} color={colors.ink} />
        )}
      </View>

      {expired ? (
        <View style={styles.center}>
          <Text style={styles.expired}>Este Pix expirou.</Text>
          <Button title="Gerar novo Pix" onPress={generate} loading={loading} style={{ alignSelf: "stretch", marginTop: 10 }} />
        </View>
      ) : (
        <>
          <View style={styles.timer}>
            <Icon name="clock" size={15} color={left < 120_000 ? colors.err : colors.muted} />
            <Text style={[styles.timerTxt, left < 120_000 && { color: colors.err }]}>Válido por {fmt(left)}</Text>
          </View>

          <Text style={styles.label}>Pix copia e cola</Text>
          <Pressable onPress={copy} style={styles.code} accessibilityRole="button" accessibilityLabel="Copiar código Pix">
            <Text style={styles.codeTxt} numberOfLines={2} selectable={Platform.OS === "web"}>
              {pix.qr_code}
            </Text>
          </Pressable>
          <Button title={copied ? "Código copiado!" : "Copiar código Pix"} variant={copied ? "gold" : "primary"} onPress={copy} style={{ marginTop: 12 }} />

          <View style={styles.steps}>
            {[
              "Abra o app do seu banco e escolha pagar com Pix.",
              Platform.OS === "web" ? "Escaneie o QR Code com o celular, ou use o copia e cola." : "Cole o código (Pix copia e cola) ou escaneie o QR Code de outro aparelho.",
              "Confirme o pagamento. Esta tela atualiza sozinha.",
            ].map((t, i) => (
              <View key={i} style={styles.step}>
                <Text style={styles.stepN}>{i + 1}</Text>
                <Text style={styles.stepT}>{t}</Text>
              </View>
            ))}
          </View>
          <View style={styles.waiting}>
            <ActivityIndicator size="small" color={colors.gold} />
            <Text style={styles.muted}>Aguardando a confirmação do pagamento…</Text>
          </View>
        </>
      )}
      {!!error && <Text style={styles.err}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: "stretch", backgroundColor: colors.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 20 },
  center: { alignItems: "center", gap: 10, paddingVertical: 10 },
  amountRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  amountLbl: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1.5, color: colors.muted, textTransform: "uppercase" },
  amount: { fontFamily: fonts.display, fontSize: 30, color: colors.ink },
  qrWrap: { alignSelf: "center", width: 220, height: 220, marginTop: 14, padding: 10, borderRadius: radius.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  qr: { width: 200, height: 200 },
  timer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 12 },
  timerTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.5, color: colors.muted, textTransform: "uppercase", marginTop: 18, marginBottom: 6 },
  code: { borderRadius: radius.sm, borderWidth: 1, borderStyle: "dashed", borderColor: colors.gold, backgroundColor: colors.cream, padding: 12 },
  codeTxt: { fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }), fontSize: 12, color: colors.ink },
  steps: { marginTop: 18, gap: 10 },
  step: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  stepN: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.night, color: colors.gold2, textAlign: "center", lineHeight: 22, fontFamily: fonts.bold, fontSize: 12, overflow: "hidden" },
  stepT: { flex: 1, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 20, color: colors.ink },
  waiting: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 18, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  muted: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  expired: { fontFamily: fonts.bold, fontSize: 15, color: colors.err, marginTop: 10 },
  err: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.err, textAlign: "center", marginTop: 12 },
});
