import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}", "./preview/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "Segoe UI", "Roboto", "Helvetica", "Arial", "sans-serif"],
      },
      colors: {
        accent: "rgb(var(--accent) / <alpha-value>)",
        accentstrong: "rgb(var(--accent-strong) / <alpha-value>)",
        accentsoft: "rgb(var(--accent-soft) / <alpha-value>)",
        accentink: "rgb(var(--accent-ink) / <alpha-value>)",
      },
    },
  },
  plugins: [],
};
export default config;
