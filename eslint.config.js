// Flat config: typescript-eslint recommended rules over the whole workspace.
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["**/node_modules/", "contracts/", "data/", "**/dist/", "**/.next/"],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "no-eval": "error",
      "no-new-func": "error",
    },
  },
);
