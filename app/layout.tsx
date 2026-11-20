import type { Metadata } from "next"; import { Geist } from "next/font/google"; import "./globals.css"; import { ThemeProvider } from "@/components/providers/theme-provider";
const geist=Geist({variable:"--font-geist-sans",subsets:["latin"]});
export const metadata:Metadata={title:{default:"ORBE — Finanças pessoais",template:"%s | ORBE"},description:"Sua vida financeira, em órbita."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="pt-BR" suppressHydrationWarning><body className={`${geist.variable} antialiased`}><ThemeProvider>{children}</ThemeProvider></body></html>}
