import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}", "./lib/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 50:"#eef3f8",100:"#d7e2ee",200:"#b0c4da",300:"#7fa1c0",400:"#4c7ba3",500:"#2f608c",600:"#1e4a73",700:"#142b4a",800:"#0f2138",900:"#0a1829" },
        brand: { DEFAULT: "#2563eb", dark: "#1d4ed8", light: "#dbeafe" },
        sky2: "#38bdf8",
      },
      fontFamily: { sans: ["'Plus Jakarta Sans'","ui-sans-serif","system-ui","-apple-system","Segoe UI","sans-serif"] },
      boxShadow: {
        soft: "0 4px 24px rgba(20,43,74,0.08)",
        card: "0 1px 3px rgba(20,43,74,0.08), 0 8px 24px rgba(20,43,74,0.06)",
      },
    },
  },
  plugins: [],
};
export default config;
