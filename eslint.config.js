import eslint from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import tseslint from "typescript-eslint";

export default [
  {
    ignores: [
      "eslint.config.js",
      "postcss.config.js",
      ".lintstagedrc.mjs",
      "src-tauri",
      "dist",
      "build",
      "node_modules",
      "vite.config.ts",
      "vitest.config.ts",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    plugins: {
      "@stylistic": stylistic,
    },
    languageOptions: {
      parserOptions: {
        project: true,
      },
    },
    // ESLint
    rules: {},
  },
  // TypeScript
  {
    rules: {},
  },
  // Stylistic
  {
    rules: {},
  },
];
