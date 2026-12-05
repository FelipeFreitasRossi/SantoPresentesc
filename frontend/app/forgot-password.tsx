/* Recuperação de senha em 2 passos: e-mail → código de 6 dígitos + nova senha. */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { Button, Field } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useFx } from "@/contexts/FxContext";
import { api } from "@/services/api";
import { firstName } from "@/services/format";
import { haptic } from "@/services/haptics";
import { tokenStore } from "@/services/storage";

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string }>();
  const { refresh } = useAuth();
  const fx = useFx();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const pane = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    pane.setValue(0);
    Animated.timing(pane, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [step, pane]);

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async () => {
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Informe um e-mail válido.");
      haptic.error();
      return;
    }
    setLoading(true);
    try {
      await api.forgotPassword(email.trim());
      setStep(2);
      setCooldown(60);
      fx.toast("Se o e-mail estiver cadastrado, o código chega em instantes");
    } catch (e: any) {
      setError(e?.message ?? "Não foi possível enviar o código.");
    } finally {
      setLoading(false);
    }
  };

  const reset = async () => {
    setError("");
    if (!/^\d{6}$/.test(code)) return setError("O código tem 6 números.");
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      return setError("A nova senha precisa ter 8+ caracteres, com letras e números.");
    }
    setLoading(true);
    try {
      const res = await api.resetPassword({ email: email.trim(), code, new_password: password });
      await tokenStore.set(res.token);
      await refresh();
      haptic.success();
      fx.toast(`Senha redefinida. Bem-vindo(a) de volta, ${firstName(res.user.name)}!`);
      if (router.canDismiss()) router.dismissAll();
      router.navigate("/profile");
    } catch (e: any) {
      setError(e?.message ?? "Não foi possível redefinir a senha.");
      haptic.error();
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={styles.back} hitSlop={8} accessibilityLabel="Voltar">
          <Icon name="chevron-left" size={22} />
        </Pressable>
        <Text style={styles.eyebrow}>PASSO {step} DE 2</Text>
        <Text style={styles.title}>{step === 1 ? "Esqueceu a senha?" : "Crie uma nova senha"}</Text>
        <Text style={styles.lead}>
          {step === 1
            ? "Informe o e-mail da sua conta. Vamos enviar um código de 6 números para você criar uma nova senha."
            : `Digite o código enviado para ${email.trim()} e escolha a nova senha. O código vale por 15 minutos.`}
        </Text>

        <Animated.View style={{ gap: 12, opacity: pane, transform: [{ translateY: pane.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
          {step === 1 ? (
            <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={send} />
          ) : (
            <>
              <Field label="Código de 6 números" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />
              <Field label="Nova senha (8+ com letras e números)" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" onSubmitEditing={reset} />
            </>
          )}
          {!!error && <Text style={styles.error}>{error}</Text>}
          <Button title={step === 1 ? "Enviar código" : "Salvar nova senha"} onPress={step === 1 ? send : reset} loading={loading} />
          {step === 2 && (
            <Pressable onPress={cooldown ? undefined : send} disabled={!!cooldown} style={{ alignSelf: "center", padding: 8 }}>
              <Text style={[styles.link, cooldown ? { color: colors.muted } : null]}>
                {cooldown ? `Reenviar código em ${cooldown}s` : "Reenviar código"}
              </Text>
            </Pressable>
          )}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, maxWidth: 520, width: "100%", alignSelf: "center" },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center", marginLeft: -10, marginBottom: 14 },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold },
  title: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40, color: colors.ink, marginTop: 4 },
  lead: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.muted, marginTop: 8, marginBottom: 22 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.err },
  link: { fontFamily: fonts.bold, fontSize: 13, color: colors.primary },
});
