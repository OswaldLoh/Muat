import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Clean-architecture boundaries. Dependencies point inwards only:
 * presentation / infrastructure → application → domain.
 */
const layerBoundaries = {
  files: ["src/**/*.{ts,tsx}"],
  rules: {
    "import/no-restricted-paths": [
      "error",
      {
        zones: [
          {
            target: "./src/domain",
            from: ["./src/application", "./src/infrastructure", "./src/presentation", "./src/app"],
            message: "domain must not depend on any other layer.",
          },
          {
            target: "./src/application",
            from: ["./src/infrastructure", "./src/presentation", "./src/app"],
            message: "application may only depend on domain.",
          },
          {
            target: "./src/infrastructure",
            from: ["./src/presentation", "./src/app"],
            message: "infrastructure must not depend on presentation.",
          },
          {
            target: "./src/presentation",
            from: ["./src/infrastructure"],
            message: "presentation reaches infrastructure only through app/ route handlers (composition root).",
          },
        ],
      },
    ],
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  layerBoundaries,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Electron main process and the packaging hook are CommonJS; dist-server and release are build output.
    "electron/**",
    "scripts/after-pack.cjs",
    "dist-server/**",
    "release/**",
  ]),
]);

export default eslintConfig;
