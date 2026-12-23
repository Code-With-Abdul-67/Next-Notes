import { nextui } from "@nextui-org/react";
import path from "node:path";
import type { Config } from "tailwindcss";

// pnpm keeps transitive packages out of the root node_modules, so the usual
// "./node_modules/@nextui-org/theme/dist/**" glob matches nothing and every
// NextUI component loses its utilities (close buttons land on the left, inputs
// square, focus rings wrong). Resolve the real path of the theme package that
// ships with our direct @nextui-org/react dependency instead.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextuiTheme = path.resolve(path.dirname(require.resolve("@nextui-org/react/package.json")), "../theme/dist");

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/frontend/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/backend/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // The theme ships .mjs chunks, so match those too.
    `${nextuiTheme}/**/*.{js,mjs,cjs,ts,tsx}`,
  ],
  theme: {
    extend: {},
  },
  darkMode: "class",
  plugins: [
    nextui({
      addCommonColors: true,
      defaultTheme: "dark",
      themes: {
        dark: {
          colors: {
            background: "#0B0D12",
            foreground: "#E7EAF0",
            primary: {
              DEFAULT: "#4F46E5",
              foreground: "#FFFFFF",
            },
            focus: "#4F46E5",
          },
        },
      },
    }),
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("@tailwindcss/typography"),
  ],
};

export default config;
