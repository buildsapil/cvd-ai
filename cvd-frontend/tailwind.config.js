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
    },
  },
  plugins: [],
};
