import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VAMOLA | Doküman ve Kayıt Yönetim Sistemi",
  description: "VAMOLA kurumsal doküman ve kayıt yönetim sistemi",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
