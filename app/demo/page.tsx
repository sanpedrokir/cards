import type { Metadata } from "next";
import DemoApp from "@/components/DemoApp";

export const metadata: Metadata = {
  title: "Live demo · Vaulted Intl",
  description: "Try Vaulted Intl with sample products: dashboard, P/L, performance chart and vault. No sign-up needed.",
};

// Fully static: sample data lives in the page, no database or login.
export default function DemoPage() {
  return <DemoApp />;
}
