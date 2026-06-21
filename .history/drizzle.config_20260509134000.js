/** @type { import("drizzle-kit").Config } */
export default {
  dialect: "postgresql",
  schema: "./routes/schema.js",
  out: "./migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
};