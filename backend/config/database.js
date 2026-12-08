import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

const useSSL =
    process.env.DB_SSL === "true" ||
    Boolean(process.env.DATABASE_URL);

const pool = process.env.DATABASE_URL
    ? new Pool({
          connectionString: process.env.DATABASE_URL,
          ssl: { rejectUnauthorized: false }
      })
    : new Pool({
          host: process.env.DB_HOST,
          port: process.env.DB_PORT,
          database: process.env.DB_NAME,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          ...(useSSL ? { ssl: { rejectUnauthorized: false } } : {})
      });

// Test database connection
pool.on("connect", () => {
    console.log("PostgreSQL Connected!");
});

// Handle database error
pool.on("error", (err) => {
    console.error("Database Error:", err);
});

export default pool;