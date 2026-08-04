
import { aot } from "elysia/plugin/aot/bun";

const binary = process.argv.includes("--binary");

const result = await Bun.build({
  entrypoints: ["src/index.ts"],
  outdir: "dist",
  target: "bun",
  minify: true,
  plugins: [aot("src/index.ts", { target: "bun" })],
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
const out = result.outputs[0];
console.log(`AOT bundle: ${(out.size / 1024).toFixed(1)}KB -> ${out.path}`);

if (binary) {
  // Compile the generated AOT bundle, not src/index.ts directly. Compiling the
  // source entrypoint would skip the AOT transform and leave Elysia on its
  // runtime JIT path in the production binary.
  await Bun.$`bun build ${out.path} --compile --minify --outfile dist/keygen-dashboard`.quiet();
  console.log("Standalone binary: dist/keygen-dashboard");
}
process.exit(0);
