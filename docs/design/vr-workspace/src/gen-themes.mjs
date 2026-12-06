import fs from 'fs';
const R = new URL('../../../../', import.meta.url).pathname;
const T = await import(R + 'lib/themes.ts');
fs.writeFileSync(new URL('./themes.js', import.meta.url), 'window.VRTHEMES=' + JSON.stringify(T.THEMES) + ';');
