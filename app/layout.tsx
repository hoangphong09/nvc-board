import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Dela_Gothic_One } from "next/font/google";
import "./globals.css";

const body = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const display = Dela_Gothic_One({ subsets: ["latin", "vietnamese"], weight: "400", variable: "--font-display" });

export const metadata: Metadata = {
  title: "NVC Board",
  description: "Bộ thẻ cầu thủ của đội bóng chuyền NVC. Lọc theo vị trí trên sân và hạng thẻ.",
  // Mọi trang khi chia sẻ đều hiện tên này; ảnh lấy từ app/opengraph-image.png.
  openGraph: { title: "NVC Board", siteName: "NVC Board", type: "website", locale: "vi_VN" },
  twitter: { card: "summary_large_image", title: "NVC Board" },
};
export const viewport: Viewport = { themeColor: "#0c3a33" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
