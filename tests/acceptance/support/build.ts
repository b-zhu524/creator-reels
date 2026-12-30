import { execFileSync } from "node:child_process";
import { BUILD_ENV, NEXT_BIN } from "./next";

export default function buildApp() {
  execFileSync(process.execPath, [NEXT_BIN, "build"], {
    env: { ...process.env, ...BUILD_ENV },
    stdio: ["ignore", "inherit", "inherit"],
  });
}
