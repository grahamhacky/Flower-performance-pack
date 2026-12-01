import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = process.cwd();
const svgPath = path.join(root, 'build', 'icon.svg');
const svg = await readFile(svgPath);

await sharp(svg).resize(1024, 1024).png().toFile(path.join(root, 'build', 'icon.png'));

const sizes = [16, 24, 32, 48, 64, 128, 256];
const files = [];
for (const size of sizes) {
  const file = path.join(root, 'build', `icon-${size}.png`);
  await sharp(svg).resize(size, size).png().toFile(file);
  files.push(file);
}

const ico = await pngToIco(files);
await writeFile(path.join(root, 'build', 'icon.ico'), ico);
console.log('icon.png, icon.ico and source sizes written to build/');
