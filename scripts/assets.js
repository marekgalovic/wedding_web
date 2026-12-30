// Only public files belong here. The HTML template is bundled inside the Worker.
import { copyFileSync, globSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import sharp from 'sharp';

rmSync('dist', { recursive: true, force: true });
function copy(source, destination = source) {
  mkdirSync('dist/' + dirname(destination), { recursive: true });
  copyFileSync(source, 'dist/' + destination);
}
for (const path of globSync([
  'style.css', 'invitation.js', 'assets/*.{svg,webp}', 'assets/fonts/*.woff',
  'lib/image-heart/*.js',
])) copy(path);

// The heart uses 400px texture tiles. Keep full-size photos and EXIF out of dist.
mkdirSync('dist/assets/heart', { recursive: true });
const photos = globSync('img-*.jpg', { cwd: 'assets/heart' })
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
for (const name of photos) {
  await sharp('assets/heart/' + name).autoOrient()
    .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 86 })
    .toFile('dist/assets/heart/' + name);
}
const images = photos.map(name => './assets/heart/' + encodeURIComponent(name));
writeFileSync('dist/assets/heart/photos.js', `export const images = ${JSON.stringify(images)};\n`);

copy('node_modules/three/build/three.module.min.js', 'three.module.js');
copy('node_modules/three/LICENSE', 'three.LICENSE.txt');
const font = 'node_modules/@fontsource/great-vibes/';
copy(font + 'LICENSE', 'great-vibes/LICENSE.txt');
copy(font + '400.css', 'great-vibes/400.css');
for (const path of globSync(font + 'files/*.woff*')) copy(path, path.slice('node_modules/@fontsource/'.length));
