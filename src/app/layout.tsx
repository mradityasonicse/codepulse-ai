import type { Metadata } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "CodePulse AI — Autonomous Codebase Intelligence & Debugger",
  description:
    "AST-grounded multi-step debugging agent, interactive blast-radius graph, sandboxed RED-to-GREEN test verification, and automated PR security review.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased bg-[#07090D] text-[#E6EDF3] selection:bg-orange-500/30 selection:text-orange-100">
        {children}
      </body>
    </html>
  );
}
