import "./app/init";
import express from "express";
import "dotenv/config";

import itemsRoutes from "./routes/itemsRoutes";
import { connectRedis } from "./lib/redis";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use("/api/items", itemsRoutes);

app.get("/", async (_req, res) => {
  let redis = "unavailable";
  try {
    const client = await connectRedis();
    redis = (await client.ping()) === "PONG" ? "ok" : "error";
  } catch {
    redis = "error";
  }
  res.json({ success: true, message: "Server is running", redis });
});

async function start() {
  try {
    await connectRedis();
    console.log("Redis connected");
  } catch (err) {
    console.warn(
      "Redis unavailable — using in-memory sessions:",
      err instanceof Error ? err.message : String(err),
    );
    console.warn(
      "Sessions won't survive a restart. Install Redis (brew services start redis) or set REDIS_URL for persistence.",
    );
  }

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start();
