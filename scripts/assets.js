// Only public files belong here. The HTML template is bundled inside the Worker.
import { copyFileSync, globSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';

rmSync('dist', { recursive: true, force: true });
function copy(source, destination = source) {
  mkdirSync('dist/' + dirname(destination), { recursive: true });
  copyFileSync(source, 'dist/' + destination);
}
for (const path of globSync([
  'style.css', 'invitation.js', 'assets/*.{svg,webp}', 'assets/fonts/*.woff',
  'lib/image-heart/*.js', 'lib/image-heart/img/*.jpg',
])) copy(path);
copy('node_modules/three/build/three.module.min.js', 'three.module.js');
copy('node_modules/three/LICENSE', 'three.LICENSE.txt');
const font = 'node_modules/@fontsource/great-vibes/';
copy(font + 'LICENSE', 'great-vibes/LICENSE.txt');
copy(font + '400.css', 'great-vibes/400.css');
for (const path of globSync(font + 'files/*.woff*')) copy(path, path.slice('node_modules/@fontsource/'.length));
