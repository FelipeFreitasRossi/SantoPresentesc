import Svg, { Circle, Path } from "react-native-svg";

import { colors } from "@/constants/theme";

export type IconName =
  | "home" | "grid" | "heart" | "bag" | "user" | "search" | "check" | "close" | "chevron-right" | "chevron-left"
  | "plus" | "minus" | "truck" | "gift" | "star" | "trash" | "filter"
  | "instagram" | "mail" | "whatsapp" | "arrow-up" | "lock" | "pix" | "card" | "refresh" | "copy" | "clock" | "bell";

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
      {name === "instagram" && (
        <>
          <Path {...p} d="M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z" />
          <Circle {...p} cx={12} cy={12} r={3.8} />
          <Circle cx={17.2} cy={6.8} r={1} fill={color} />
        </>
      )}
      {name === "mail" && (
        <>
          <Path {...p} d="M4 6h16v12H4z" />
          <Path {...p} d="m4.5 6.5 7.5 6 7.5-6" />
        </>
      )}
      {name === "whatsapp" && (
        <>
          <Path {...p} d="M4 20l1.2-4A8 8 0 1 1 8 18.9z" />
          <Path {...p} d="M9.2 8.6c.3-.6.7-.6 1-.5l.7 1.6c.1.3 0 .5-.2.7l-.5.5c.6 1.2 1.6 2.2 2.8 2.8l.5-.5c.2-.2.4-.3.7-.2l1.6.7c.2.2.2.6-.4 1.1-.6.5-1.5.6-2.6.1-1.8-.8-3.2-2.3-4-4-.4-1-.2-1.8.4-2.3z" />
        </>
      )}
      {name === "arrow-up" && <Path {...p} d="M12 19V5M6 11l6-6 6 6" />}
      {name === "lock" && (
        <>
          <Path {...p} d="M6 10.5h12V20H6z" />
          <Path {...p} d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
        </>
      )}
      {name === "pix" && <Path {...p} d="M12 3.5 20.5 12 12 20.5 3.5 12zM8 12l4-4 4 4-4 4z" />}
      {name === "card" && (
        <>
          <Path {...p} d="M3.5 6.5h17v11h-17z" />
          <Path {...p} d="M3.5 10h17M7 14.5h3" />
        </>
      )}
      {name === "bell" && (
        <>
          <Path {...p} d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
          <Path {...p} d="M10 20.5a2 2 0 0 0 4 0" />
        </>
      )}
      {name === "copy" && (
        <>
          <Path {...p} d="M9 9h10v11H9z" />
          <Path {...p} d="M5 15V4h10" />
        </>
      )}
      {name === "clock" && (
        <>
          <Circle {...p} cx={12} cy={12} r={8.5} />
          <Path {...p} d="M12 7.5V12l3 2" />
        </>
      )}
      {name === "refresh" && (
        <>
          <Path {...p} d="M19 12a7 7 0 1 1-2.1-5" />
          <Path {...p} d="M19 4.5V8h-3.5" />
        </>
      )}
    </Svg>
  );
}
