import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1c2733",
        desk: "#f3f6f9",
        line: "#d9e1e8",
        accent: { DEFAULT: "#0f766e", soft: "#d8f0ec", deep: "#0a4f4a" },
        mark: "#f7d774",
      },
      fontFamily: {
        display: ["Georgia", "Cambria", "'Times New Roman'", "serif"],
        body: ["ui-sans-serif", "system-ui", "-apple-system", "'Segoe UI'", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
