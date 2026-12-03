import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: { extend: { colors: { void: "#050914", cyan: "#2de8ff", violet: "#a970ff" }, fontFamily: { mono: ["var(--font-mono)", "monospace"] } } },
  plugins: [],
};
export default config;
