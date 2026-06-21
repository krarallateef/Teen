const fs = require('fs');
const postcss = require('postcss');
const cssnano = require('cssnano');

const css = fs.readFileSync('src/App.css', 'utf8');

// Use cssnano with preset-default to remove duplicates but try to keep readability
postcss([
    cssnano({
        preset: ['default', {
            discardComments: false,     // keep comments
            normalizeWhitespace: false, // try to keep some whitespace
            mergeLonghand: false        // don't aggressively merge
        }]
    })
])
.process(css, { from: 'src/App.css', to: 'src/App.optimized.css' })
.then(result => {
    fs.writeFileSync('src/App.optimized.css', result.css);
    console.log('Done optimizing.');
});
