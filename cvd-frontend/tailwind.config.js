/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#16181d", // main text
        sub: "#5b6270", // secondary text
        line: "#d9dce1", // borders
        wash: "#f5f6f8", // quiet panel background
        accent: { DEFAULT: "#1f4f8f", dark: "#173c6d", wash: "#e9eff7" }, // the one accent colour
        bad: "#a4262c", // errors
        warn: "#7a5200", // cautions
      },
      keyframes: {
        appear: { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "none" } },
        typing: { "0%, 80%, 100%": { opacity: "0.25" }, "40%": { opacity: "1" } },
        grow: { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
      },
      animation: {
        appear: "appear 180ms ease-out", // new content settles in
        typing: "typing 1s ease-in-out infinite", // the dots while an answer is written
        grow: "grow 180ms ease-out", // a result bar fills from the left
      },
    },
  },
  plugins: [],
};
