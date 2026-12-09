import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        risk: {
          safe: "#15803d",
          caution: "#b45309",
          high: "#c2410c",
          critical: "#b91c1c",
        },
      },
    },
  },
  plugins: [],
};

export default config;
