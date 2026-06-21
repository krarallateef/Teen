/** @type { import("drizzle-kit").Config } */
export default {
  dialect: "sqlite",
  schema: "./routes/schema.js",
  out: "./migrations",
  driver: "d1-http",
  dbCredentials: {
    wranglerConfigPath: "wrangler.toml",
    dbName: "DB", // اسم الـ binding في wrangler.toml
  },
};