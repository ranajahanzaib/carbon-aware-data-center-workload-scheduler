import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "CarbonShift — Computing in sync with the grid",
  description:
    "A reproducible laboratory for multi-region, carbon-aware workload scheduling.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
