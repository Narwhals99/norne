/* Run with Node and sharp from the repo root. Keep the 4 by 2 grid aligned. */
const sharp = require('sharp');
(async () => {
  for (const [name, width] of [['table',1672],['fanik',1672],['gorfog',1672],['court',576]]) {
    const info = await sharp('tools/tavern/'+name+'.png').resize(width).webp({quality:86})
      .toFile('art/ui/tavern/'+name+'.webp');
    console.log(name, info.width, info.height, info.size);
  }
})();
