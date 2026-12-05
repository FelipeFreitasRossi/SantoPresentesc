import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Endereço da API.
 * 1) EXPO_PUBLIC_API_URL (produção ou rede específica)
 * 2) Em desenvolvimento no celular: o mesmo IP do computador que roda o Expo, porta 8000
 * 3) Web / simulador: localhost
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (Platform.OS === "web") return "http://localhost:8000/api";
  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri ? hostUri.split(":")[0] : null;
  if (host) return `http://${host}:8000/api`;
  return Platform.OS === "android" ? "http://10.0.2.2:8000/api" : "http://localhost:8000/api";
}

export const API_URL = resolveApiUrl();

/** Origem do servidor (sem /api), para montar o endereço das imagens enviadas pelo painel. */
export const API_ORIGIN = API_URL.replace(/\/api$/, "");

/** Imagens enviadas pelo painel ficam como "/api/images/<id>"; as externas já são URLs completas. */
export function resolveImage(uri?: string | null): string | undefined {
  if (!uri) return undefined;
  return uri.startsWith("/") ? API_ORIGIN + uri : uri;
}
