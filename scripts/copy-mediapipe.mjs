// کپی مدل و فایل‌های wasm برای جداسازی پس‌زمینه از node_modules به public/
// تا همه‌چیز از دامنه‌ی خود پروژه لود شود (بدون CDN گوگل).
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('node_modules/@mediapipe/selfie_segmentation');
const dest = path.resolve('public/mediapipe/selfie_segmentation');

if (!fs.existsSync(src)) {
  console.warn('[copy-mediapipe] پکیج @mediapipe/selfie_segmentation پیدا نشد؛ از آن می‌گذریم.');
  process.exit(0);
}

fs.mkdirSync(dest, { recursive: true });
let count = 0;
for (const file of fs.readdirSync(src)) {
  if (/\.(js|wasm|tflite|binarypb)$/.test(file) && !file.endsWith('.d.ts')) {
    fs.copyFileSync(path.join(src, file), path.join(dest, file));
    count += 1;
  }
}
console.log(`[copy-mediapipe] ${count} فایل در public/mediapipe کپی شد.`);
