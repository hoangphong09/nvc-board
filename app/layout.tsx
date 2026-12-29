import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Big_Shoulders } from "next/font/google";
import "./globals.css";

const body = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600"], variable: "--font-body" });
const display = Big_Shoulders({ subsets: ["latin", "vietnamese"], weight: ["700", "800"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "NVC Board, thẻ cầu thủ bóng chuyền",
  description: "Bộ thẻ cầu thủ của đội bóng chuyền NVC. Lọc theo vị trí trên sân, hạng thẻ hoặc tìm theo tên.",
};
export const viewport: Viewport = { themeColor: "#0c3a33" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
