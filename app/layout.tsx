import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
export const metadata: Metadata = {
  title: { default: "ORBE — Finanças pessoais", template: "%s | ORBE" },
  description: "Sua vida financeira, em órbita.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ORBE",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f5f7f6",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
        (function () {
          try {
            var theme = localStorage.getItem("orbe-theme");

            if (theme !== "light" && theme !== "dark") {
              theme = "light";
            }

            document.documentElement.classList.toggle(
              "dark",
              theme === "dark"
            );
          } catch (e) {}
        })();
      `,
          }}
        />
      </head>
      <body className={`${geist.variable} antialiased`}>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
