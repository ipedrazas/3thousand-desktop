import { execSync } from "child_process";

export default {
  // Run prettier on all files except src-tauri
  "**/*": "prettier --write --ignore-unknown",
  // Run cargo fmt once for all Rust files in src-tauri
  "src-tauri/**/*.{rs,toml}": (filenames) => {
    // Only run cargo fmt if there are Rust files staged
    if (filenames.length > 0) {
      execSync("cargo fmt", {
        cwd: "src-tauri",
        stdio: "inherit",
      });
    }
    // Return empty array - cargo fmt already ran above
    return [];
  },
};
