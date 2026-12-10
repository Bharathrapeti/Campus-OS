import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { initSocketServer } from './realtime/socket.js';

const httpServer = http.createServer(app);
initSocketServer(httpServer);

httpServer.listen(env.PORT, () => {
  console.log(`CampusOS API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down CampusOS API gracefully...`);
  httpServer.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
