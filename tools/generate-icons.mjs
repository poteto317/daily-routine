import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { buildIconPipeline, readIconInputs } from "./icon-targets.mjs";

const { svgBuffer, targets } = readIconInputs(process.cwd());

for (const { target, outputPath } of targets) {
  const png = await buildIconPipeline(sharp, svgBuffer, target)
    .png()
    .toBuffer();
  writeFileSync(outputPath, png);
  console.log(`Generated ${target.file} (${target.size}x${target.size})`);
}
