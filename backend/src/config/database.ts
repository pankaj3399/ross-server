import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ssl:
    process.env.NODE_ENV === "production"
      ? { rejectUnauthorized: false }
      : false,
});

// An idle client dropped by the server (e.g. Neon suspending) emits "error" on the pool;
// without a listener Node treats it as uncaught and kills the process.
pool.on("error", (error) => {
  console.error("Idle database client error:", error);
});

export default pool;
