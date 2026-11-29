import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#09090B",
        surface: "#121216",
        elevated: "#17171C",
        line: "#22222A",
        ink: "#FAFAFA",
        muted: "#A1A1AA",
        like: "#10B981",
        rate: "#F59E0B",
        pass: "#EF4444",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        modal: "0 40px 120px -40px rgba(0,0,0,0.9)",
        card: "0 24px 70px -30px rgba(0,0,0,0.85)",
        lift: "0 28px 56px -34px rgba(0,0,0,0.95), inset 0 1px 0 rgba(255,255,255,0.06)",
        focus: "0 0 0 1px rgba(16,185,129,0.45), 0 14px 34px -18px rgba(16,185,129,0.4)",
      },
      keyframes: {
        equalizer: {
          "0%, 100%": { transform: "scaleY(0.28)" },
          "50%": { transform: "scaleY(1)" },
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        equalizer: "equalizer 900ms ease-in-out infinite",
        "fade-up": "fade-up 380ms ease-out both",
        "fade-in": "fade-in 500ms ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
