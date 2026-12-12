import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#ffffff", 2: "rgba(238,248,255,.82)", 3: "rgba(238,248,255,.74)" },
        slateink: { DEFAULT: "#232a3b", 2: "#555f74" },
        acc: { DEFAULT: "#8eeaff", ink: "#05283b" },
        risk: {
          safe: "#7ee0b0",
          caution: "#ffd166",
          high: "#ffa774",
          critical: "#ff7b7b",
        },
      },
      fontFamily: {
        disp: ["var(--font-disp)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      transitionTimingFunction: {
        water: "cubic-bezier(.22,1,.36,1)",
        swell: "cubic-bezier(.45,0,.55,1)",
      },
      borderRadius: { glass: "36px" },
    },
  },
  plugins: [],
};

export default config;
