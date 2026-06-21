const sqlite3 = require('sqlite3');
const { promisify } = require('util');

const db = new sqlite3.Database(':memory:');
const run = promisify(db.run.bind(db));
const all = promisify(db.all.bind(db));
const get = promisify(db.get.bind(db));

async function setup() {
    await run('CREATE TABLE products (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)');
    await run('CREATE TABLE collections (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE)');
    await run('CREATE TABLE product_collections (product_id INTEGER, collection_id INTEGER, PRIMARY KEY (product_id, collection_id))');

    await run('INSERT INTO collections (name) VALUES ("Test Collection")');

    const productCount = 1000;
    for (let i = 0; i < productCount; i++) {
        await run('INSERT INTO products (name) VALUES (?)', [`Product ${i}`]);
    }
}

async function benchmarkOriginal(ids, collectionId) {
    const start = Date.now();
    for (const id of ids) {
        await run('INSERT OR IGNORE INTO product_collections (product_id, collection_id) VALUES (?, ?)', [id, collectionId]);
    }
    const end = Date.now();
    return end - start;
}

async function benchmarkOptimized(ids, collectionId) {
    const start = Date.now();
    if (ids.length > 0) {
        const placeholders = ids.map(() => '(?, ?)').join(',');
        const params = [];
        ids.forEach(id => {
            params.push(id, collectionId);
        });
        await run(`INSERT OR IGNORE INTO product_collections (product_id, collection_id) VALUES ${placeholders}`, params);
    }
    const end = Date.now();
    return end - start;
}

async function main() {
    await setup();
    const colRes = await get('SELECT id FROM collections WHERE name = ?', ["Test Collection"]);
    const collectionId = colRes.id;
    const products = await all('SELECT id FROM products');
    const ids = products.map(p => p.id);

    console.log(`Benchmarking with ${ids.length} products...`);

    const originalTime = await benchmarkOriginal(ids, collectionId);
    console.log(`Original method took: ${originalTime}ms`);

    // Reset table
    await run('DELETE FROM product_collections');

    const optimizedTime = await benchmarkOptimized(ids, collectionId);
    console.log(`Optimized method took: ${optimizedTime}ms`);

    console.log(`Improvement: ${((originalTime - optimizedTime) / originalTime * 100).toFixed(2)}%`);
}

main().catch(console.error);
