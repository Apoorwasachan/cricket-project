import http from "http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import "./models/index.js";
import authRoutes from "./routes/authRoutes.js";
import matchRoutes from "./routes/matchRoutes.js";
import predictionRoutes from "./routes/predictionRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import askRoutes from "./routes/askRoutes.js";
import { seedAdminUser } from "./services/authService.js";
import { seedDemoMatch } from "./services/matchService.js";
import { startDemoSimulator, stopDemoSimulator } from "./services/simulatorService.js";
import { closeWebSocketHub, initWebSocketHub } from "./services/wsHub.js";
import { getLlmStatus } from "./services/llmClient.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();
const server = http.createServer(app);

// Core middleware
app.use(helmet());
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());

// BRD contract health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// M1: Auth and roles
app.use("/api/auth", authRoutes);

// M2: Matches, sequenced balls, scoreboard, and admin simulate
app.use("/api/matches", matchRoutes);

// M4: Predictions and leaderboard
app.use("/api/matches", predictionRoutes);

// M5: Fan chat (rate-limited + moderated)
app.use("/api/matches", chatRoutes);

// M6(b): Grounded "Ask the match" Q&A
app.use("/api/matches", askRoutes);

// 404 & central error handlers (must come after routes)
app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  await connectDB();
  await seedAdminUser();
  await seedDemoMatch();

  // M3: Realtime WebSocket hub on /ws?matchId=<id>&since=<seq>
  initWebSocketHub(server);

  server.listen(env.port, () => {
    const aiStatus = getLlmStatus();
    console.log(`Server running on port ${env.port} (${env.nodeEnv})`);
    console.log(`AI mode: ${aiStatus.provider} (${aiStatus.model})`);
    if (env.simulator.autoStart) {
      startDemoSimulator();
    } else {
      console.log(
        `Demo auto-simulator paused (set AUTO_SIMULATE_DEMO=true in server/.env to start)`
      );
    }
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down...`);
    stopDemoSimulator();
    closeWebSocketHub();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
