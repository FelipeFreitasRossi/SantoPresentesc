export type IconName =
  | "home" | "bag" | "shirt" | "tag" | "folder" | "users" | "logout" | "search" | "plus" | "close" | "chevron-left"
  | "refresh" | "upload" | "trash" | "star" | "truck" | "alert" | "external" | "menu" | "arrow-up" | "arrow-down" | "check";

const P: Record<IconName, string> = {
  home: "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
  bag: "M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8zM9 8V6.5a3 3 0 0 1 6 0V8",
  shirt: "M8 4 4 6.5l1.8 4L8 9.6V20h8V9.6l2.2.9 1.8-4L16 4c-.6 1.4-2.1 2.4-4 2.4S8.6 5.4 8 4z",
  tag: "M3.5 12.2V4.5h7.7l9.3 9.3-7.7 7.7zM8 8h.01",
  folder: "M3.5 6.5h6l2 2h9v10h-17z",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.9-3.4 3.4-5 6.5-5s5.6 1.6 6.5 5M16 4.4a3.5 3.5 0 0 1 0 6.2M18 15.3c1.7.7 2.9 2.2 3.5 4.7",
  logout: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  "chevron-left": "m15 5-7 7 7 7",
  refresh: "M19 12a7 7 0 1 1-2.1-5M19 4.5V8h-3.5",
  upload: "M12 16V4M7 9l5-5 5 5M4.5 15v4.5h15V15",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  star: "m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z",
  truck: "M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  alert: "M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2h.01",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  menu: "M4 7h16M4 12h16M4 17h16",
  "arrow-up": "M12 19V5M6 11l6-6 6 6",
  "arrow-down": "M12 5v14M6 13l6 6 6-6",
  check: "M5 12.5l4.5 4.5L19 7.5",
};

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}
