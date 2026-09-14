import { createRequire } from "node:module";
const require = createRequire(
  new URL("./apps/backend/package.json", import.meta.url),
);
const js = require("@eslint/js"),
  ts = require("typescript-eslint"),
  globals = require("globals");
export default ts.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.medusa/**",
      "**/.next/**",
      "**/dist/**",
      "**/.turbo/**",
      ".hall-*/**",
      "playwright-report/**",
      "test-results/**",
      "apps/backend/packages/api/src/modules/**/migrations/.snapshot*",
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-require-imports": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrors: "none",
          ignoreRestSiblings: true,
        },
      ],
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  // This schema deliberately rejects ASCII control characters from guest notes.
  {
    files: ["apps/backend/packages/api/src/lib/cart-schema.ts"],
    rules: { "no-control-regex": "off" },
  },
);
