import Svg, { Circle, Path } from "react-native-svg";

import { colors } from "@/constants/theme";

export type IconName =
  | "home" | "grid" | "heart" | "bag" | "user" | "search" | "check" | "close" | "chevron-right" | "chevron-left"
  | "plus" | "minus" | "truck" | "gift" | "star" | "trash" | "filter";

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  fill?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 22, color = colors.ink, fill = "none", strokeWidth = 1.7 }: Props) {
  const p = { stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "home" && <Path {...p} d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />}
      {name === "grid" && <Path {...p} d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />}
      {name === "heart" && (
        <Path
          {...p}
          fill={fill}
          d="M12 20s-7-4.4-9.2-8.6C1.2 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.4 3.7 3.8 6.9C19 15.6 12 20 12 20z"
        />
      )}
      {name === "bag" && (
        <>
          <Path {...p} d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8z" />
          <Path {...p} d="M9 8V6.5a3 3 0 0 1 6 0V8" />
        </>
      )}
      {name === "user" && (
        <>
          <Circle {...p} cx={12} cy={8} r={4} />
          <Path {...p} d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </>
      )}
      {name === "search" && (
        <>
          <Circle {...p} cx={11} cy={11} r={7} />
          <Path {...p} d="m20 20-3.5-3.5" />
        </>
      )}
      {name === "check" && <Path {...p} d="M5 12.5l4.5 4.5L19 7.5" />}
      {name === "close" && <Path {...p} d="M6 6l12 12M18 6 6 18" />}
      {name === "chevron-right" && <Path {...p} d="m9 5 7 7-7 7" />}
      {name === "chevron-left" && <Path {...p} d="m15 5-7 7 7 7" />}
      {name === "plus" && <Path {...p} d="M12 5v14M5 12h14" />}
      {name === "minus" && <Path {...p} d="M5 12h14" />}
      {name === "truck" && (
        <>
          <Path {...p} d="M3 6h11v10H3zM14 9h4l3 3v4h-7" />
          <Circle {...p} cx={7} cy={17.5} r={1.8} />
          <Circle {...p} cx={17} cy={17.5} r={1.8} />
        </>
      )}
      {name === "gift" && (
        <>
          <Path {...p} d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13" />
          <Path {...p} d="M12 7c-2-4-7-4-7-1.5S9 7 12 7zm0 0c2-4 7-4 7-1.5S15 7 12 7z" />
        </>
      )}
      {name === "star" && <Path {...p} fill={fill} d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z" />}
      {name === "trash" && <Path {...p} d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />}
      {name === "filter" && <Path {...p} d="M4 6h16M7 12h10M10 18h4" />}
    </Svg>
  );
}
