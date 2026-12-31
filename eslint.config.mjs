import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Ported design-prototype UI: keep its markup as-is, relax purely stylistic rules.
  { files: ["src/ui/**"], rules: { "react/no-unescaped-entities": "off", "@typescript-eslint/no-explicit-any": "off" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "scripts/clerk-check/.next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".claude/worktrees/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    "e2e/.auth/**",
    ".supabase-local/**",
    "src/ui/bay04/reference/*.js",
  ]),
]);

export default eslintConfig;
