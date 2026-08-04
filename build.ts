
import { aot } from "elysia/plugin/aot/bun";

const binary = process.argv.includes("--binary");
const useAot = process.argv.includes("--aot");

const result = await Bun.build({
  entrypoints: ["src/index.ts"],
  outdir: "dist",
  target: "bun",
  minify: true,
  ...(useAot ? { plugins: [aot("src/index.ts", { target: "bun" })] } : {}),
  ...(binary
    ? {
        // Production uses Bun's native compiler. The Elysia AOT plugin is
        // opt-in because this Elysia beta's AOT output has broken lifecycle
        // behavior when bundled or compiled as a standalone executable.
        compile: {
          outfile: "keygen-dashboard",
          autoloadPackageJson: true,
        },
      }
    : {}),
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
const out = result.outputs[0];
const label = useAot ? "AOT " : "";
console.log(`${label}${binary ? "standalone binary" : "bundle"}: ${(out.size / 1024).toFixed(1)}KB -> ${out.path}`);
process.exit(0);
