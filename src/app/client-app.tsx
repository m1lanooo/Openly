"use client";
import dynamic from "next/dynamic";

// The prototype keeps its state in the browser (localStorage), so render client-side only.
const OpenlyApp = dynamic(() => import("@/components/OpenlyApp"), { ssr: false });

export default function ClientApp() {
  return <OpenlyApp />;
}
