import type { Metadata } from "next";
import "./globals.css";
import { AtelierHeader } from "@/components/AtelierHeader";

export const metadata: Metadata = {
  title: "LoomVoice — Acoustic Handloom & Family Voice Tapestry",
  description:
    "Transform any spoken voice, lullaby, or phrase into a mathematically weaveable 4- or 8-shaft handloom draft, strummable cloth, .wif v1.1 CAD file, and collaborative heirloom on AWS Amplify Gen 3.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="min-h-screen bg-surface-canvas text-text-primary font-sans">
        <a href="#main-content" className="skip-link">
          Skip to main studio
        </a>
        <AtelierHeader />
        <main id="main-content" className="min-h-[calc(100vh-3.5rem)]">
          {children}
        </main>
        <footer className="border-t border-border-hairline bg-surface-raised">
          <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-text-muted">
            <p className="m-0">
              LoomVoice Atelier · Open-source Apache-2.0 · Real 4/8-shaft handloom drafts exported as <span className="font-mono text-text-secondary">.wif v1.1</span>
            </p>
            <p className="m-0 font-mono tabular-nums">
              AWS Amplify Gen 3 Basic · Managed PostgreSQL 17 + pgvector · $0.00/mo
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
