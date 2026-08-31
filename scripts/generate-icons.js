import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

// Clean vector SVG of the exact official Notebookly logo
const brandSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <filter id="subtle-shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#0038ff" flood-opacity="0.15" />
    </filter>
  </defs>

  <!-- Left Bookmark Ribbon -->
  <path
    d="M116 128C116 119.163 123.163 112 132 112H192C200.837 112 208 119.163 208 128V392C208 397.669 203.228 402.132 197.604 401.328L162 376L126.396 401.328C120.772 402.132 116 397.669 116 392V128Z"
    fill="#0040FF"
  />

  <!-- Right Upper Section: Folded Sheet Note -->
  <!-- Main upper block with diagonal bottom cutoff -->
  <path
    d="M304 128C304 119.163 311.163 112 320 112H352L396 156V164C396 170.627 390.627 176 384 176L304 256V128Z"
    fill="#0040FF"
  />
  <!-- Top-Right Folded Corner (Dog ear) -->
  <path
    d="M352 112L396 156H364C357.373 156 352 150.627 352 144V112Z"
    fill="#002DB3"
    opacity="0.9"
  />

  <!-- Right Lower Section: Checkmark -->
  <path
    d="M236 262C241.6 256.4 250.4 256.4 256 262L294 300C299.6 305.6 308.4 305.6 314 300L384 230C389.6 224.4 398.4 224.4 404 230L406 232C411.6 237.6 411.6 246.4 406 252L314 344C305.2 352.8 290.8 352.8 282 344L224 286C218.4 280.4 218.4 271.6 224 266L236 262Z"
    fill="#0040FF"
  />
</svg>
`;

// App Icon with subtle clean backdrop or transparent
const standaloneIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <!-- Left Bookmark Ribbon -->
  <path
    d="M120 120C120 111.163 127.163 104 136 104H196C204.837 104 212 111.163 212 120V396C212 401.897 205.187 405.152 200.5 401.4L166 373.8L131.5 401.4C126.813 405.152 120 401.897 120 396V120Z"
    fill="#003BFB"
  />

  <!-- Right Upper Section: Folded Sheet Note -->
  <path
    d="M308 120C308 111.163 315.163 104 324 104H354L396 146V152C396 156.418 392.418 160 388 160L308 240V120Z"
    fill="#003BFB"
  />
  <path
    d="M354 104L396 146H366C359.373 146 354 140.627 354 134V104Z"
    fill="#002699"
  />

  <!-- Right Lower Section: Checkmark -->
  <path
    d="M236 258C240.686 253.314 248.314 253.314 253 258L294 299C298.686 303.686 306.314 303.686 311 299L387 223C391.686 218.314 399.314 218.314 404 223L405 224C409.686 228.686 409.686 236.314 405 241L311 335C304.75 341.25 294.25 341.25 288 335L224 271C219.314 266.314 219.314 258.686 224 254L236 258Z"
    fill="#003BFB"
  />
</svg>`;

// Maskable Icon with safe area padding
const maskableIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" fill="#FFFFFF" />
  <g transform="translate(64, 64) scale(0.75)">
    <!-- Left Bookmark Ribbon -->
    <path
      d="M120 120C120 111.163 127.163 104 136 104H196C204.837 104 212 111.163 212 120V396C212 401.897 205.187 405.152 200.5 401.4L166 373.8L131.5 401.4C126.813 405.152 120 401.897 120 396V120Z"
      fill="#003BFB"
    />
    <!-- Right Upper Section: Folded Sheet Note -->
    <path
      d="M308 120C308 111.163 315.163 104 324 104H354L396 146V152C396 156.418 392.418 160 388 160L308 240V120Z"
      fill="#003BFB"
    />
    <path
      d="M354 104L396 146H366C359.373 146 354 140.627 354 134V104Z"
      fill="#002699"
    />
    <!-- Right Lower Section: Checkmark -->
    <path
      d="M236 258C240.686 253.314 248.314 253.314 253 258L294 299C298.686 303.686 306.314 303.686 311 299L387 223C391.686 218.314 399.314 218.314 404 223L405 224C409.686 228.686 409.686 236.314 405 241L311 335C304.75 341.25 294.25 341.25 288 335L224 271C219.314 266.314 219.314 258.686 224 254L236 258Z"
      fill="#003BFB"
    />
  </g>
</svg>`;

async function generateAllIcons() {
  const publicDir = path.resolve('public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  // 1. Write official icon.svg
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), standaloneIconSvg);
  console.log('Generated icon.svg');

  const svgBuffer = Buffer.from(standaloneIconSvg);
  const maskableSvgBuffer = Buffer.from(maskableIconSvg);

  // 2. icon-192.png
  await sharp(svgBuffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(publicDir, 'icon-192.png'));
  console.log('Generated icon-192.png');

  // 3. icon-512.png
  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'icon-512.png'));
  console.log('Generated icon-512.png');

  // 4. icon-maskable-512.png
  await sharp(maskableSvgBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'icon-maskable-512.png'));
  console.log('Generated icon-maskable-512.png');

  // 5. apple-touch-icon.png (180x180)
  await sharp(maskableSvgBuffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));
  console.log('Generated apple-touch-icon.png');

  // 6. favicon-32x32.png and favicon.png
  await sharp(svgBuffer)
    .resize(32, 32)
    .png()
    .toFile(path.join(publicDir, 'favicon.png'));
  await sharp(svgBuffer)
    .resize(32, 32)
    .png()
    .toFile(path.join(publicDir, 'favicon-32x32.png'));
  await sharp(svgBuffer)
    .resize(16, 16)
    .png()
    .toFile(path.join(publicDir, 'favicon-16x16.png'));
  console.log('Generated favicons');
}

generateAllIcons().catch(console.error);
