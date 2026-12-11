import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}", "./lib/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 50: "#eef3f8", 100: "#d7e2ee", 200: "#b0c4da", 300: "#7fa1c0", 400: "#4c7ba3", 500: "#2f608c", 600: "#1e4a73", 700: "#142b4a", 800: "#0f2138", 900: "#0a1829", 950: "#060f1c" },
        brand: { DEFAULT: "#2563eb", dark: "#1d4ed8", light: "#dbeafe" },
        sky2: "#38bdf8",
      },
      fontFamily: { sans: ["'Plus Jakarta Sans'", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"] },
      borderRadius: { "4xl": "2rem" },
      boxShadow: {
        soft: "0 4px 24px rgba(20,43,74,0.08)",
        card: "0 1px 2px rgba(20,43,74,0.05), 0 8px 24px -8px rgba(20,43,74,0.10)",
        lift: "0 2px 4px rgba(20,43,74,0.06), 0 16px 40px -12px rgba(20,43,74,0.18)",
        glow: "0 8px 32px -6px rgba(37,99,235,0.45)",
        "card-dark": "0 1px 2px rgba(0,0,0,0.35), 0 12px 32px -12px rgba(0,0,0,0.55)",
      },
      backgroundImage: {
        aurora: "linear-gradient(120deg, #142b4a 0%, #1e4a73 38%, #2563eb 72%, #38bdf8 115%)",
        "aurora-soft": "linear-gradient(120deg, rgba(20,43,74,0.06), rgba(37,99,235,0.08) 55%, rgba(56,189,248,0.12))",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "sheet-up": { from: { opacity: "0", transform: "translateY(28px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "pop-in": { from: { opacity: "0", transform: "scale(0.97) translateY(6px)" }, to: { opacity: "1", transform: "scale(1) translateY(0)" } },
        "aurora-drift": {
          "0%, 100%": { transform: "translate(0,0) scale(1)" },
          "50%": { transform: "translate(4%, -3%) scale(1.08)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.45s cubic-bezier(0.22,1,0.36,1) both",
        "sheet-up": "sheet-up 0.35s cubic-bezier(0.22,1,0.36,1) both",
        "pop-in": "pop-in 0.25s cubic-bezier(0.22,1,0.36,1) both",
        "aurora-drift": "aurora-drift 14s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
