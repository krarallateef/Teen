let db;
const isCloudflare = typeof globalThis.caches !== 'undefined';

// دالة لتحويل استعلامات Postgres ($1, $2) إلى SQLite (?)
const translateSql = (sql) => sql.replace(/\$([0-9]+)/g, '?');

if (!isCloudflare && typeof process !== 'undefined') {
    // Local development using sqlite3
    // We use dynamic imports with the 'node:' prefix to ensure these modules
    // are only loaded in a Node.js environment and are not bundled by Wrangler.
    const { default: path } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    // Use a variable to prevent esbuild from bundling sqlite3 for Cloudflare
    const sqlite3Pkg = 'sqlite3';
    const { default: sqlite3 } = await import(sqlite3Pkg);
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const DB_PATH = path.resolve(__dirname, 'dress_store.db');
    db = new sqlite3.Database(DB_PATH);
    db.run("PRAGMA foreign_keys = ON");
    console.log('🏠 Running on Local SQLite');
}

const query = (text, params = []) => {
    // استخدام sqlite3 المحلي
    return new Promise((resolve, reject) => {
        db.all(translateSql(text), params, (err, rows) => {
            if (err) reject(err);
            else resolve({ rows, rowCount: rows.length });
        });
    });
};

const run = async (text, params = []) => {
    return new Promise((resolve, reject) => {
        db.run(translateSql(text), params, function(err) {
            if (err) reject(err);
            else resolve({ 
                lastID: this.lastID, 
                changes: this.changes, 
                rows: [],
                rowCount: this.changes 
            });
        });
    });
};

export const batch = async (statements) => {
    // Fallback محلي باستخدام المعاملات التقليدية لـ SQLite3
    const client = await connect();
    try {
        await client.begin();
        const results = [];
        for (const s of statements) {
            results.push(await client.run(s.sql, s.params));
        }
        await client.commit();
        return results;
    } catch (e) {
        await client.rollback();
        throw e;
    }
};

export const connect = async () => {
    return {
        query,
        run,
        begin: () => run('BEGIN TRANSACTION'),
        commit: () => run('COMMIT'),
        rollback: () => run('ROLLBACK'),
        release: () => {}
    };
};

export { query, run };