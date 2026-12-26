import type { Metadata, Viewport } from "next";
import "./style.css";

export const metadata: Metadata = {
  title: {
    default: "Maxpreci AssetHub — Asset Management",
    template: "%s · Maxpreci AssetHub",
  },
  description: "Maxpreci AssetHub — internal company asset register, assignment and maintenance management system.",
  applicationName: "Maxpreci AssetHub",
};

export const viewport: Viewport = {
  themeColor: "#0f1c2b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
