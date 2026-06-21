const fs = require('fs');

const cssContent = fs.readFileSync('client/src/App.css', 'utf-8');

// Basic regex to find CSS rules and blocks
const ruleRegex = /([^{]+)\s*\{([^}]+)\}/g;
let match;
const rules = [];

while ((match = ruleRegex.exec(cssContent)) !== null) {
    const selector = match[1].trim();
    const declarationsStr = match[2].trim();
    if (!selector.startsWith('@')) {
        rules.push({ selector, declarationsStr });
    }
}

console.log(`Found ${rules.length} CSS rules.`);

const duplicatedSelectors = {};
rules.forEach((rule, index) => {
    if (!duplicatedSelectors[rule.selector]) {
        duplicatedSelectors[rule.selector] = [];
    }
    duplicatedSelectors[rule.selector].push(index);
});

const duplicates = Object.entries(duplicatedSelectors).filter(([_, indices]) => indices.length > 1);

console.log(`Found ${duplicates.length} duplicated selectors.`);
if (duplicates.length > 0) {
    console.log('Examples of duplicated selectors:');
    duplicates.slice(0, 5).forEach(([selector, indices]) => {
        console.log(`- ${selector} (${indices.length} times)`);
    });
}
