import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "LogiTrack TMS | Premium Logistics Transportation Management System",
  description: "Automate load posting, bids management, dispatching, geofence alerts, CDL tracking, and Stripe payouts with the zero-cost LogiTrack dashboard.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}

