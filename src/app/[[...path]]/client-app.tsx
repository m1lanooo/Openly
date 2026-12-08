"use client";
import dynamic from "next/dynamic";

// The app runs in the browser (it keeps an optimistic local copy and saves in the background).
const OpenlyApp = dynamic(() => import("@/components/OpenlyApp"), { ssr: false });

export default function ClientApp() {
  return <OpenlyApp />;
}
