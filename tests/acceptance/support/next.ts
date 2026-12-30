export const NEXT_BIN = "node_modules/next/dist/bin/next";

export const BUILD_ENV = {
  NODE_ENV: "production",
  NEXT_DIST_DIR: "artifacts/next",
  SOURCES_MODE: "fixture",
  LLM_MODE: "fixture",
} as const;
