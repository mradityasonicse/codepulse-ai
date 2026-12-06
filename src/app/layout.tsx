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
  title: "RepoSage — Unified Agentic Software Engineering Platform",
  description:
    "Six-agent lifecycle framework (M1–M6) with checkpointed state machine, mandatory human gates G1 & G2, persistent AST/vector/decision memory, and sandboxed RED-to-GREEN verification.",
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
