const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="primaryBlue" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0052FF" />
      <stop offset="100%" stop-color="#0046E5" />
    </linearGradient>
    <linearGradient id="foldBlue" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0035B8" />
      <stop offset="100%" stop-color="#00298C" />
    </linearGradient>
  </defs>

  <!-- Left Bookmark Ribbon with curved top and notched bottom -->
  <path
    d="M 56 74 C 56 60.7 66.7 50 80 50 H 152 C 165.3 50 176 60.7 176 74 V 448 C 176 454.8 168.2 458.8 162.6 454.5 L 116 418.5 L 69.4 454.5 C 63.8 458.8 56 454.8 56 448 Z"
    fill="url(#primaryBlue)"
  />

  <!-- Right Upper Section: Folded Sheet with diagonal cut -->
  <path
    d="M 314 74 C 314 60.7 324.7 50 338 50 H 404 L 460 106 V 128 L 314 274 Z"
    fill="url(#primaryBlue)"
  />

  <!-- Top-Right Fold Flap (Darker depth fold) -->
  <path
    d="M 404 50 L 460 106 H 418 C 410.3 106 404 99.7 404 92 V 50 Z"
    fill="url(#foldBlue)"
  />

  <!-- Right Lower Section: Bold Checkmark (Checkmark Tick Glyph) -->
  <path
    d="M 204 290 C 196.2 282.2 196.2 269.8 204 262 C 211.8 254.2 224.2 254.2 232 262 L 302 332 C 308.2 338.2 318.8 338.2 325 332 L 448 209 C 452 205 456.5 204 460 204 V 270 L 334 396 C 322 408 302 408 290 396 L 204 310 Z"
    fill="url(#primaryBlue)"
  />
</svg>
`;

async function generate() {
  const publicDir = path.join(__dirname, '..', 'public');
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgContent);

  const svgBuffer = Buffer.from(svgContent);

  // Generate PNG sizes
  await sharp(svgBuffer).resize(512, 512).png().toFile(path.join(publicDir, 'icon-512.png'));
  await sharp(svgBuffer).resize(192, 192).png().toFile(path.join(publicDir, 'icon-192.png'));
  await sharp(svgBuffer).resize(180, 180).png().toFile(path.join(publicDir, 'apple-touch-icon.png'));
  await sharp(svgBuffer).resize(32, 32).png().toFile(path.join(publicDir, 'favicon-32x32.png'));
  await sharp(svgBuffer).resize(16, 16).png().toFile(path.join(publicDir, 'favicon-16x16.png'));
  await sharp(svgBuffer).resize(64, 64).png().toFile(path.join(publicDir, 'favicon.png'));

  // Maskable icon with safe-zone padding
  await sharp(svgBuffer)
    .resize(380, 380)
    .extend({
      top: 66,
      bottom: 66,
      left: 66,
      right: 66,
      background: { r: 248, g: 250, b: 252, alpha: 1 },
    })
    .png()
    .toFile(path.join(publicDir, 'icon-maskable-512.png'));

  console.log('All logo assets generated successfully!');
}

generate().catch(console.error);
