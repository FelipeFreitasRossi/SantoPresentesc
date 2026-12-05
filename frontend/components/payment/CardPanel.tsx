/* Cartão de crédito dentro do app. Os dados vão direto para o Mercado Pago (token); o servidor só recebe o token. */
import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Button, Field } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { api, ApiError } from "@/services/api";
import { cpfError, maskCpf, onlyDigits } from "@/services/cpf";
import { money } from "@/services/format";
import { haptic } from "@/services/haptics";
import { CardError, createCardToken, luhn, maskCardNumber, maskExpiry, parseExpiry } from "@/services/mercadopago";
import type { InstallmentInfo, Order, PaymentConfig } from "@/types";

type Errors = Partial<Record<"number" | "name" | "expiry" | "cvv" | "cpf", string>>;

export function CardPanel({ order, config, onResult }: { order: Order; config: PaymentConfig; onResult: (o: Order) => void }) {
  const { user } = useAuth();
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [owner, setOwner] = useState(!!user?.cpf_number);
  const [cpf, setCpf] = useState(user?.cpf_number ? maskCpf(user.cpf_number) : "");
  const [info, setInfo] = useState<InstallmentInfo | null>(null);
  const [infoLoading, setInfoLoading] = useState(false);
  const [installments, setInstallments] = useState(1);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<{ text: string; tone: "err" | "info" } | null>(null);
  const [busy, setBusy] = useState(false);
  const lastBin = useRef("");

  const digits = onlyDigits(number);
  const bin = digits.slice(0, 8);

  // Bandeira e parcelas pelos primeiros 8 dígitos
  useEffect(() => {
    if (bin.length < 8) {
      if (bin.length < 6) {
        setInfo(null);
        lastBin.current = "";
      }
      return;
    }
    if (bin === lastBin.current) return;
    lastBin.current = bin;
    setInfoLoading(true);
    const t = setTimeout(() => {
      api
        .installments(order.id, bin)
        .then((r) => {
          setInfo(r);
          setInstallments(1);
          setErrors((e) => ({ ...e, number: undefined }));
        })
        .catch((e: ApiError) => {
          setInfo(null);
          setErrors((er) => ({ ...er, number: e.message }));
        })
        .finally(() => setInfoLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [bin, order.id]);

  useEffect(() => {
    if (owner && user?.cpf_number) setCpf(maskCpf(user.cpf_number));
  }, [owner, user?.cpf_number]);

  const costs = useMemo(() => info?.payer_costs ?? [], [info]);
  const chosen = costs.find((c) => c.installments === installments) ?? costs[0];

  const validate = (): boolean => {
    const e: Errors = {};
    if (!luhn(digits)) e.number = "Número do cartão inválido";
    if (name.trim().split(/\s+/).length < 2) e.name = "Nome como está impresso no cartão";
    if (!parseExpiry(expiry)) e.expiry = "Validade inválida ou vencida";
    const cv = onlyDigits(cvv);
    if (cv.length < 3 || cv.length > 4) e.cvv = "CVV inválido";
    const ce = cpfError(cpf);
    if (ce) e.cpf = ce;
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    setMessage(null);
    if (!validate()) {
      haptic.error();
      return;
    }
    if (!info) {
      setMessage({ text: "Aguarde identificarmos a bandeira do cartão.", tone: "info" });
      return;
    }
    if (!config.public_key) return;
    setBusy(true);
    try {
      const token = await createCardToken(config.public_key, { number: digits, holderName: name, expiry, cvv, holderCpf: cpf });
      const r = await api.payCard(order.id, {
        token,
        payment_method_id: info.payment_method_id,
        issuer_id: info.issuer_id,
        installments: chosen?.installments ?? 1,
        cardholder_cpf: onlyDigits(cpf),
      });
      if (r.status === "approved") {
        haptic.success();
      } else {
        haptic.error();
        setCvv("");
        setMessage({ text: r.message, tone: r.status === "pending" ? "info" : "err" });
      }
      onResult(r.order);
    } catch (e) {
      haptic.error();
      setCvv("");
      const err = e as Error;
      setMessage({ text: err instanceof CardError ? err.message : err.message || "Não foi possível pagar agora.", tone: "err" });
    } finally {
      setBusy(false);
    }
  };

  const preview = maskCardNumber(digits.padEnd(16, "•")).slice(0, 19);

  return (
    <View style={styles.box}>
      {/* Pré-visualização do cartão */}
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Icon name="card" size={22} color={colors.gold2} />
          {info?.thumbnail ? (
            <Image source={{ uri: info.thumbnail }} style={styles.brand} contentFit="contain" />
          ) : infoLoading ? (
            <ActivityIndicator size="small" color={colors.gold2} />
          ) : (
            <Text style={styles.brandTxt}>{info?.payment_method_id?.toUpperCase() ?? ""}</Text>
          )}
        </View>
        <Text style={styles.cardNum}>{preview}</Text>
        <View style={styles.cardBottom}>
          <Text style={styles.cardName} numberOfLines={1}>{name.trim().toUpperCase() || "NOME DO TITULAR"}</Text>
          <Text style={styles.cardExp}>{expiry || "MM/AA"}</Text>
        </View>
      </View>

      <View style={styles.form}>
        <Field label="Número do cartão" value={maskCardNumber(number)} onChangeText={setNumber} keyboardType="number-pad" autoComplete="cc-number" textContentType="creditCardNumber" maxLength={23} error={!!errors.number} />
        {!!errors.number && <Text style={styles.fieldErr}>{errors.number}</Text>}
        <Field label="Nome impresso no cartão" value={name} onChangeText={setName} autoCapitalize="characters" autoComplete="cc-name" maxLength={60} error={!!errors.name} />
        {!!errors.name && <Text style={styles.fieldErr}>{errors.name}</Text>}
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Field label="Validade (MM/AA)" value={expiry} onChangeText={(v) => setExpiry(maskExpiry(v))} keyboardType="number-pad" autoComplete="cc-exp" maxLength={5} error={!!errors.expiry} />
            {!!errors.expiry && <Text style={styles.fieldErr}>{errors.expiry}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Field label="CVV" value={cvv} onChangeText={(v) => setCvv(onlyDigits(v).slice(0, 4))} keyboardType="number-pad" autoComplete="cc-csc" secureTextEntry maxLength={4} error={!!errors.cvv} />
            {!!errors.cvv && <Text style={styles.fieldErr}>{errors.cvv}</Text>}
          </View>
        </View>

        {!!user?.cpf_number && (
          <Pressable onPress={() => { setOwner(!owner); if (owner) setCpf(""); }} style={styles.ownerRow} accessibilityRole="checkbox" accessibilityState={{ checked: owner }}>
            <View style={[styles.check, owner && styles.checkOn]}>{owner && <Icon name="check" size={13} color={colors.white} strokeWidth={2.6} />}</View>
            <Text style={styles.ownerTxt}>O cartão está no meu nome (usar o CPF da conta)</Text>
          </Pressable>
        )}
        {!owner && (
          <>
            <Field label="CPF do titular do cartão" value={cpf} onChangeText={(v) => setCpf(maskCpf(v))} keyboardType="number-pad" maxLength={14} error={!!errors.cpf} />
            {!!errors.cpf && <Text style={styles.fieldErr}>{errors.cpf}</Text>}
          </>
        )}

        {costs.length > 0 && (
          <View>
            <Text style={styles.label}>Parcelas</Text>
            <View style={styles.installments}>
              {costs.map((c) => {
                const on = c.installments === (chosen?.installments ?? 1);
                return (
                  <Pressable key={c.installments} onPress={() => setInstallments(c.installments)} style={[styles.inst, on && styles.instOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                    <Text style={[styles.instMain, on && { color: colors.cream }]}>
                      {c.installments}x {money(Math.round(c.installment_amount * 100))}
                    </Text>
                    <Text style={[styles.instSub, on && { color: colors.gold2 }]}>
                      {c.rate ? `total ${money(Math.round(c.total_amount * 100))}` : "sem juros"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {message && <Text style={[styles.msg, message.tone === "err" ? styles.msgErr : styles.msgInfo]}>{message.text}</Text>}

        <Button
          title={chosen && chosen.installments > 1 ? `Pagar ${chosen.installments}x de ${money(Math.round(chosen.installment_amount * 100))}` : `Pagar ${money(order.total_cents)}`}
          onPress={submit}
          loading={busy}
          style={{ marginTop: 6 }}
        />
        <View style={styles.secure}>
          <Icon name="lock" size={13} color={colors.muted} />
          <Text style={styles.secureTxt}>Os dados do cartão são enviados com criptografia direto ao Mercado Pago. A loja não vê nem guarda o número do seu cartão.</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: "stretch", backgroundColor: colors.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 20 },
  card: { borderRadius: 16, backgroundColor: colors.night, padding: 18, height: 170, justifyContent: "space-between", borderWidth: 1, borderColor: "rgba(217,200,164,0.3)" },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { width: 48, height: 28 },
  brandTxt: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.5, color: colors.gold2 },
  cardNum: { fontFamily: fonts.semibold, fontSize: 20, letterSpacing: 2, color: colors.cream },
  cardBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 10 },
  cardName: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5, letterSpacing: 1.2, color: "rgba(245,245,239,0.8)" },
  cardExp: { fontFamily: fonts.semibold, fontSize: 13, color: "rgba(245,245,239,0.8)" },
  form: { marginTop: 18, gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  fieldErr: { fontFamily: fonts.medium, fontSize: 12, color: colors.err, marginTop: -4 },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  ownerTxt: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.ink },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.5, color: colors.muted, textTransform: "uppercase", marginBottom: 8, marginTop: 4 },
  installments: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  inst: { minWidth: 110, flexGrow: 1, paddingVertical: 9, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cream },
  instOn: { backgroundColor: colors.night, borderColor: colors.night },
  instMain: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  instSub: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 1 },
  msg: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, padding: 12, borderRadius: radius.sm, textAlign: "center" },
  msgErr: { backgroundColor: "#f6dcda", color: colors.err },
  msgInfo: { backgroundColor: colors.sand, color: colors.ink },
  secure: { flexDirection: "row", gap: 8, alignItems: "flex-start", marginTop: 6 },
  secureTxt: { flex: 1, fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.muted },
});
