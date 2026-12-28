import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        elevated: "var(--bg-elevated)",
        sunken: "var(--bg-sunken)",
        ink: {
          DEFAULT: "var(--ink-primary)",
          muted: "var(--ink-secondary)",
          faint: "var(--ink-tertiary)",
        },
        iron: {
          DEFAULT: "var(--border-iron)",
          strong: "var(--border-strong)",
        },
        bronze: {
          DEFAULT: "var(--accent-bronze)",
          bright: "var(--accent-bronze-bright)",
          dim: "var(--accent-bronze-dim)",
        },
        carmine: {
          DEFAULT: "var(--accent-carmine)",
          ink: "var(--accent-carmine-ink)",
        },
        verdigris: {
          DEFAULT: "var(--accent-verdigris)",
        },
      },
      fontFamily: {
        lapidary: ['"Forum"', '"Palatino Linotype"', '"Book Antiqua"', "Georgia", "serif"],
        serif: ['"Cormorant Garamond"', '"Palatino Linotype"', '"Book Antiqua"', "Georgia", "serif"],
        sans: ['"IBM Plex Sans"', '"Segoe UI"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "Consolas", "monospace"],
      },
      letterSpacing: {
        inscription: "0.22em",
        rubric: "0.14em",
      },
    },
  },
  plugins: [],
};

export default config;
