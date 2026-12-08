// Standalone preview bundle of the same app, for sharing without a server.
import { createRoot } from "react-dom/client";
import OpenlyApp from "../src/components/OpenlyApp";

createRoot(document.getElementById("root")!).render(<OpenlyApp />);
