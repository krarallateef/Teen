const fs = require('fs');
const { SourceMapConsumer } = require('source-map');
const map = JSON.parse(fs.readFileSync('dist/assets/ProductDetail-CIZzqTho.js.map', 'utf8'));
const consumer = new SourceMapConsumer(map);
for (const genLine of [14240, 14245, 14248, 14252, 14255, 14260]) {
  console.log('gen', genLine, '=>', consumer.originalPositionFor({ line: genLine, column: 0 }));
}
