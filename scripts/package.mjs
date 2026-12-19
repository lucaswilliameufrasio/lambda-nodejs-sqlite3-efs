import { execSync } from "node:child_process";
import { existsSync, rmSync, mkdirSync, cpSync } from "node:fs";
import { stripNodeModules } from "./strip-modules.mjs";

const useDocker = process.argv.includes("--docker") || process.env["BUILD_IN_DOCKER"] === "true";

if (!existsSync("dist/index.js")) {
  throw new Error("Build output not found. Run `pnpm run build` first.");
}

if (existsSync("lambda.zip")) {
  rmSync("lambda.zip");
}

if (existsSync("staging")) {
  rmSync("staging", { recursive: true });
}

if (useDocker) {
  console.log("Building in Docker for Linux arm64...");

  execSync(
    "docker buildx build " +
      "--platform linux/arm64 " +
      "-f docker/build.Dockerfile " +
      "-t lambda-builder " +
      ".",
    { stdio: "inherit" },
  );

  execSync(
    "docker run --rm --entrypoint sh -v $(pwd):/output lambda-builder -c 'cp /build/lambda.zip /output/'",
    { stdio: "inherit" },
  );

  console.log("Lambda zip created via Docker");
} else {
  console.log("Creating production-minimal lambda.zip...");

  mkdirSync("staging/dist", { recursive: true });

  cpSync("dist/index.js", "staging/dist/index.js");
  cpSync("run.sh", "staging/run.sh");
  cpSync("package.json", "staging/package.json");
  cpSync("pnpm-lock.yaml", "staging/pnpm-lock.yaml");
  cpSync("pnpm-workspace.yaml", "staging/pnpm-workspace.yaml");

  // A flat node_modules: the zip must not depend on pnpm's symlinked layout.
  execSync(
    "pnpm install --prod --frozen-lockfile --config.node-linker=hoisted --dir staging 2>&1",
    { stdio: "inherit" },
  );

  rmSync("staging/package.json");
  rmSync("staging/pnpm-lock.yaml");
  rmSync("staging/pnpm-workspace.yaml");

  stripNodeModules("staging/node_modules");

  execSync(
    "cd staging && zip -r ../lambda.zip . " +
      '-x "node_modules/.cache/*"',
    { stdio: "inherit" },
  );

  rmSync("staging", { recursive: true });

  const stats = existsSync("lambda.zip")
    ? execSync("ls -lh lambda.zip", { encoding: "utf8" }).trim()
    : "";
  console.log(`Created ${stats}`);
}
