/**
 * Paleta derivada da logo oficial:
 * creme do fundo da logo + terracota do traço, com preto quente e champanhe
 * para as superfícies premium (cartão Santo Club, seções escuras).
 */
export const colors = {
  primary: "#8F3013", // terracota da logo — botões, destaques, estados ativos
  primaryLight: "#A9482A", // terracota mais clara — pressionado / hover
  primaryDeep: "#6E230D", // terracota escura — textos sobre fundos claros quentes
  night: "#141110", // preto quente — seções escuras e cartão
  night2: "#24201C", // preto elevado — gradientes discretos
  ink: "#1C1815", // texto principal
  cream: "#F5F5EF", // fundo (mesmo creme da logo)
  paper: "#FCFCF8", // cards e campos
  sand: "#ECE7DC", // blocos de apoio
  gold: "#A8844F", // latão — rótulos e pontos sobre fundo claro
  gold2: "#D9C8A4", // champanhe — detalhes sobre fundo escuro
  onDark: "#F5F0E4", // texto sobre fundo escuro
  muted: "#7A716B", // texto secundário
  line: "rgba(28,24,21,0.10)",
  ok: "#3D7A56",
  err: "#B3261E",
  white: "#FFFFFF",
} as const;

export const fonts = {
  display: "CormorantGaramond_600SemiBold",
  displayMedium: "CormorantGaramond_500Medium",
  displayItalic: "CormorantGaramond_500Medium_Italic",
  body: "Manrope_400Regular",
  medium: "Manrope_500Medium",
  semibold: "Manrope_600SemiBold",
  bold: "Manrope_700Bold",
} as const;

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;

export const shadow = {
  shadowColor: "#1C1815",
  shadowOpacity: 0.16,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 10 },
  elevation: 6,
} as const;

export const SIZE_ORDER = ["PP", "P", "M", "G", "GG", "XG", "XGG"];

/** Equivalente a StyleSheet.absoluteFillObject, para espalhar em estilos. */
export const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

/** Logo oficial (proporção original: 681 × 1172). */
export const LOGO = {
  color: require("../assets/logo.png"),
  light: require("../assets/logo-light.png"),
  ratio: 681 / 1172,
};
