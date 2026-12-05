import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { Totals } from "@/components/Totals";
import { Button, Field, Segmented, SmartImage } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useFx } from "@/contexts/FxContext";
import { useQuote } from "@/hooks/useQuote";
import { api, lookupCep } from "@/services/api";
import { birthError, birthToIso, cpfError, maskCpf, maskDate, onlyDigits } from "@/services/cpf";
import { money } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { Address, PaymentMethod, ShippingOption } from "@/types";

type Form = Omit<Address, "complement"> & { complement: string };
const EMPTY: Form = { cep: "", street: "", number: "", complement: "", district: "", city: "", state: "" };
const REQUIRED: (keyof Form)[] = ["cep", "street", "number", "district", "city", "state"];

export default function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const { user, refresh } = useAuth();
  const cart = useCart();
  const fx = useFx();
  const { quote, error: quoteError } = useQuote();
  const [form, setForm] = useState<Form>(EMPTY);
  const [invalid, setInvalid] = useState<Set<keyof Form>>(new Set());
  const [cepMsg, setCepMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>("pix");
  const [gift, setGift] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const placed = useRef(false);
  const [shipOpts, setShipOpts] = useState<ShippingOption[] | null>(null);
  const [shipLoading, setShipLoading] = useState(false);
  const [shipErr, setShipErr] = useState("");
  // CPF (contas antigas, criadas antes de o CPF ser obrigatório)
  const needsCpf = !!user && !user.has_cpf;
  const [fullName, setFullName] = useState(user?.name ?? "");
  const [cpf, setCpf] = useState("");
  const [birth, setBirth] = useState("");
  const [cpfErr, setCpfErr] = useState<{ cpf?: string; birth?: string; name?: string }>({});

  const loadShipping = async (cep: string) => {
    setShipLoading(true);
    setShipErr("");
    try {
      const r = await api.shippingOptions({ cep, items: cart.payload() });
      setShipOpts(r.options);
      const keep = r.options.find((o) => o.id === cart.options.shipping);
      cart.setOptions({ cep, shipping: keep ? keep.id : r.options[0]?.id ?? null });
    } catch (e: any) {
      setShipOpts(null);
      setShipErr(e?.message ?? "Não foi possível calcular o frete");
      cart.setOptions({ cep, shipping: null });
    } finally {
      setShipLoading(false);
    }
  };

  // Começa sempre sem frete escolhido: ele depende do CEP digitado nesta tela
  useEffect(() => {
    cart.setOptions({ cep: "", shipping: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (placed.current) return;
    if (!user) router.replace({ pathname: "/auth", params: { next: "checkout" } });
    else if (!cart.lines.length) router.replace("/cart");
  }, [user, cart.lines.length]);

  const set = (k: keyof Form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (invalid.has(k)) setInvalid((s) => { const n = new Set(s); n.delete(k); return n; });
  };

  const onCep = async (raw: string) => {
    let v = raw.replace(/\D/g, "").slice(0, 8);
    if (v.length > 5) v = `${v.slice(0, 5)}-${v.slice(5)}`;
    set("cep")(v);
    if (v.length === 9) {
      loadShipping(v);
      setCepMsg({ text: "Buscando endereço…", ok: true });
      try {
        const a = await lookupCep(v);
        setForm((f) => ({ ...f, cep: v, street: a.street || f.street, district: a.district || f.district, city: a.city, state: a.state }));
        setCepMsg({ text: "Endereço encontrado ✓", ok: true });
        haptic.success();
      } catch {
        setCepMsg({ text: "CEP não encontrado. Preencha o endereço manualmente.", ok: false });
      }
    } else {
      setCepMsg(null);
      setShipOpts(null);
      if (cart.options.shipping) cart.setOptions({ shipping: null });
    }
  };

  const submit = async () => {
    setError("");
    if (needsCpf) {
      const e = { cpf: cpfError(cpf) ?? undefined, birth: birthError(birth) ?? undefined, name: fullName.trim().split(/\s+/).length < 2 ? "Nome completo, como no documento" : undefined };
      setCpfErr(e);
      if (e.cpf || e.birth || e.name) {
        setError("Confira seus dados (CPF, nascimento e nome).");
        haptic.error();
        return;
      }
    }
    const bad = new Set<keyof Form>();
    REQUIRED.forEach((k) => { if (!form[k].trim()) bad.add(k); });
    if (form.cep && !/^\d{5}-?\d{3}$/.test(form.cep)) bad.add("cep");
    if (form.state && form.state.trim().length !== 2) bad.add("state");
    setInvalid(bad);
    if (bad.size) {
      setError("Confira os campos destacados.");
      haptic.error();
      return;
    }
    if (!cart.options.shipping) {
      setError("Escolha a forma de entrega.");
      haptic.error();
      return;
    }
    setSubmitting(true);
    try {
      if (needsCpf) {
        try {
          await api.setCpf({ cpf: onlyDigits(cpf), birth_date: birthToIso(birth)!, name: fullName.trim() });
          await refresh();
        } catch (e: any) {
          setCpfErr({ cpf: e?.message ?? "Não foi possível validar o CPF" });
          throw e;
        }
      }
      const order = await api.createOrder({
        items: cart.payload(),
        address: { ...form, state: form.state.trim().toUpperCase(), complement: form.complement.trim() || null },
        shipping_service: cart.options.shipping,
        coupon_code: cart.options.coupon || null,
        payment_method: payment,
        gift_message: gift.trim() || null,
      });
      placed.current = true;
      cart.setLastOrder(order);
      router.replace("/order-success");
      cart.clear();
      refresh();
    } catch (e: any) {
      setError(e?.message ?? "Não foi possível concluir o pedido");
      fx.toast(e?.message ?? "Erro no pedido", { type: "err" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/cart"))} style={styles.back} hitSlop={8} accessibilityLabel="Voltar">
          <Icon name="chevron-left" size={22} />
        </Pressable>
        <View style={styles.steps}>
          <Text style={[styles.step, styles.stepOn]}>Sacola</Text>
          <Text style={styles.sep}>›</Text>
          <Text style={[styles.step, styles.stepOn]}>Entrega e pagamento</Text>
          <Text style={styles.sep}>›</Text>
          <Text style={styles.step}>Confirmação</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Finalizar compra</Text>
        {user && <Text style={styles.who}>Comprando como <Text style={styles.b}>{user.name}</Text> · {user.email}</Text>}

        {needsCpf && (
          <>
            <Text style={styles.label}>SEUS DADOS</Text>
            <Text style={styles.miniMeta}>Precisamos do seu CPF para emitir a nota fiscal e liberar o pagamento. Ele é conferido e fica vinculado só a esta conta.</Text>
            <Field label="Nome completo (como no documento)" value={fullName} onChangeText={(v) => { setFullName(v); setCpfErr((x) => ({ ...x, name: undefined })); }} autoComplete="name" error={!!cpfErr.name} />
            {!!cpfErr.name && <Text style={styles.fieldErr}>{cpfErr.name}</Text>}
            <View style={styles.grid}>
              <View style={{ flex: 1 }}>
                <Field label="CPF" value={cpf} onChangeText={(v) => { setCpf(maskCpf(v)); setCpfErr((x) => ({ ...x, cpf: undefined })); }} keyboardType="number-pad" maxLength={14} error={!!cpfErr.cpf} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Nascimento (DD/MM/AAAA)" value={birth} onChangeText={(v) => { setBirth(maskDate(v)); setCpfErr((x) => ({ ...x, birth: undefined })); }} keyboardType="number-pad" maxLength={10} error={!!cpfErr.birth} />
              </View>
            </View>
            {!!(cpfErr.cpf || cpfErr.birth) && <Text style={styles.fieldErr}>{cpfErr.cpf ?? cpfErr.birth}</Text>}
          </>
        )}

        <Text style={styles.label}>ENDEREÇO DE ENTREGA</Text>
        <View style={styles.grid}>
          <Field label="CEP" value={form.cep} onChangeText={onCep} keyboardType="number-pad" maxLength={9} error={invalid.has("cep")} style={{ flex: 1 }} />
          <View style={{ flex: 1, justifyContent: "center" }}>
            {cepMsg && <Text style={[styles.cepMsg, { color: cepMsg.ok ? colors.ok : colors.err }]}>{cepMsg.text}</Text>}
          </View>
        </View>
        <Field label="Rua" value={form.street} onChangeText={set("street")} error={invalid.has("street")} />
        <View style={styles.grid}>
          <Field label="Número" value={form.number} onChangeText={set("number")} error={invalid.has("number")} style={{ flex: 1 }} />
          <Field label="Complemento" value={form.complement} onChangeText={set("complement")} style={{ flex: 2 }} />
        </View>
        <Field label="Bairro" value={form.district} onChangeText={set("district")} error={invalid.has("district")} />
        <View style={styles.grid}>
          <Field label="Cidade" value={form.city} onChangeText={set("city")} error={invalid.has("city")} style={{ flex: 3 }} />
          <Field label="UF" value={form.state} onChangeText={(v) => set("state")(v.toUpperCase())} maxLength={2} autoCapitalize="characters" error={invalid.has("state")} style={{ flex: 1 }} />
        </View>

        <Text style={styles.label}>ENTREGA</Text>
        {shipLoading ? (
          <View style={styles.shipInfo}><ActivityIndicator color={colors.primary} /><Text style={styles.miniMeta}>Calculando frete…</Text></View>
        ) : shipErr ? (
          <Text style={[styles.cepMsg, { color: colors.err }]}>{shipErr}</Text>
        ) : !shipOpts ? (
          <Text style={styles.miniMeta}>Informe o CEP para ver as opções de entrega.</Text>
        ) : (
          <View style={{ gap: 8 }}>
            {shipOpts.map((o) => {
              const on = cart.options.shipping === o.id;
              return (
                <Pressable
                  key={o.id}
                  onPress={() => { haptic.select(); cart.setOptions({ shipping: o.id }); }}
                  style={[styles.ship, on && styles.shipOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioDot} />}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.miniName}>{o.name}{o.company && o.company !== "SantoPresentesc" ? ` · ${o.company}` : ""}</Text>
                    <Text style={styles.miniMeta}>
                      {o.days_min === o.days_max ? `${o.days_max} dias úteis` : `${o.days_min} a ${o.days_max} dias úteis`}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    {o.free && o.original_price_cents ? <Text style={styles.oldPrice}>{money(o.original_price_cents)}</Text> : null}
                    <Text style={[styles.miniTotal, o.free && { color: colors.ok }]}>{o.price_cents ? money(o.price_cents) : "Grátis"}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={styles.label}>PAGAMENTO</Text>
        <Segmented
          value={payment}
          onChange={(v) => { haptic.select(); setPayment(v); }}
          options={[
            { value: "pix", label: "Pix", hint: "QR Code no app" },
            { value: "credit_card", label: "Cartão de crédito", hint: "Em até 6x, no app" },
          ]}
        />

        <Text style={styles.label}>MENSAGEM DE PRESENTE (OPCIONAL)</Text>
        <Field label="Escreva uma mensagem para quem vai receber" value={gift} onChangeText={setGift} multiline maxLength={300} />

        <Text style={styles.label}>RESUMO</Text>
        <View style={styles.summary}>
          {quote?.lines.map((l) => (
            <View key={`${l.product_id}${l.variant}`} style={styles.mini}>
              <SmartImage uri={l.image} style={{ width: 48, height: 58 }} rounded={8} />
              <View style={{ flex: 1 }}>
                <Text style={styles.miniName} numberOfLines={1}>{l.name}</Text>
                <Text style={styles.miniMeta}>{l.quantity}× {money(l.unit_price_cents)}{l.variant ? ` · ${l.variant}` : ""}</Text>
              </View>
              <Text style={styles.miniTotal}>{money(l.total_cents)}</Text>
            </View>
          ))}
          <Totals quote={quote} error={quoteError} />
          <Text style={styles.notice}>
            Os pontos entram na sua conta assim que o pagamento for aprovado. Preços e estoque são confirmados no momento do pedido.
          </Text>
        </View>

        <Text style={styles.legal}>
          Ao confirmar, você concorda com os{" "}
          <Text style={styles.legalLink} onPress={() => router.push("/legal/termos")}>Termos de uso</Text>, a{" "}
          <Text style={styles.legalLink} onPress={() => router.push("/legal/trocas")}>Política de trocas</Text> e a{" "}
          <Text style={styles.legalLink} onPress={() => router.push("/legal/privacidade")}>Política de privacidade</Text>.
          Você paga na próxima tela, sem sair do app; o pagamento é processado com segurança pelo Mercado Pago.
        </Text>
        {!!error && <Text style={styles.err}>{error}</Text>}
        <Button title="Confirmar e ir para o pagamento" onPress={submit} loading={submitting} disabled={!quote || !cart.options.shipping} style={{ marginTop: 18, marginBottom: insets.bottom + 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  steps: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, flexWrap: "wrap" },
  step: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 1, color: colors.muted, textTransform: "uppercase" },
  stepOn: { color: colors.primary },
  sep: { color: colors.muted },
  body: { padding: 20, gap: 12, maxWidth: 700, width: "100%", alignSelf: "center" },
  title: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42, color: colors.ink },
  who: { fontFamily: fonts.body, fontSize: 13.5, color: colors.muted },
  b: { fontFamily: fonts.bold, color: colors.ink },
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 2, color: colors.muted, marginTop: 14 },
  grid: { flexDirection: "row", gap: 10 },
  cepMsg: { fontFamily: fonts.medium, fontSize: 12.5 },
  summary: { backgroundColor: colors.paper, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.line },
  mini: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  miniName: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.ink },
  miniMeta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  miniTotal: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.ink },
  notice: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, backgroundColor: colors.sand, borderRadius: 12, padding: 12, marginTop: 14, lineHeight: 17 },
  err: { fontFamily: fonts.medium, color: colors.err, marginTop: 8 },
  fieldErr: { fontFamily: fonts.medium, fontSize: 12, color: colors.err, marginTop: -6 },
  shipInfo: { flexDirection: "row", alignItems: "center", gap: 10 },
  ship: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  shipOn: { borderColor: colors.primary, borderWidth: 1.5, backgroundColor: "rgba(143,48,19,0.04)" },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  oldPrice: { fontFamily: fonts.body, fontSize: 11, color: colors.muted, textDecorationLine: "line-through" },
  legal: { fontFamily: fonts.body, fontSize: 12, lineHeight: 18, color: colors.muted, marginTop: 14 },
  legalLink: { fontFamily: fonts.semibold, color: colors.primary, textDecorationLine: "underline" },
});
