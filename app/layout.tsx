import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  JetBrains_Mono,
  Manrope,
} from "next/font/google";
import { ScrollReveal } from "@/components/ScrollReveal";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["cyrillic", "latin"],
  weight: "variable",
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["cyrillic", "latin"],
  weight: "variable",
  variable: "--font-manrope",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "700"],
  variable: "--font-jetbrains",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://stealthbypass.xyz";

const themeScript = `
(function () {
  try {
    var key = "sb-theme";
    var stored = localStorage.getItem(key);
    var theme = stored === "light" ? "light" : "dark";
    var root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    root.classList.add("reveal-ready");
    window.setTimeout(function () {
      if (!root.classList.contains("reveal-done")) {
        root.classList.add("reveal-fallback");
      }
    }, 3000);
  } catch (error) {}
})();
`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "StealthBypass — подключение, лицензии и настройки в одном месте",
    template: "%s — StealthBypass",
  },
  description:
    "StealthBypass — закрытая платформа для управления подключением, лицензиями и конфигурацией. Один аккаунт, полный контроль, минимум лишнего.",
  applicationName: "StealthBypass",
  keywords: ["StealthBypass", "подключение", "лицензии", "настройки", "контроль доступа"],
  authors: [{ name: "StealthBypass" }],
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: siteUrl,
    siteName: "StealthBypass",
    title: "StealthBypass — всё под контролем. Без следов.",
    description:
      "Единый контур для подключения, лицензий и настроек. Создай аккаунт и получи доступ к платформе.",
  },
  twitter: {
    card: "summary_large_image",
    title: "StealthBypass — всё под контролем. Без следов.",
    description:
      "Единый контур для подключения, лицензий и настроек. Создай аккаунт и получи доступ к платформе.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2ead8" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1420" },
  ],
  colorScheme: "dark light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ru"
      data-theme="dark"
      className={`${cormorant.variable} ${manrope.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Перейти к содержимому
        </a>
        <ScrollReveal />
        {children}
      </body>
    </html>
  );
}
