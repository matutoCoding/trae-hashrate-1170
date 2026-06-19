import app from './app.js';
import { WebSocketServer } from 'ws';
import { setWebSocketServer } from './services/parallelCall.js';
import { closeDb } from './db/index.js';

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  console.log(`Server ready on port ${PORT}`);
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  console.log('WebSocket client connected');

  ws.on('message', (message) => {
    console.log('Received:', message.toString());
  });

  ws.on('close', () => {
    console.log('WebSocket client disconnected');
  });
});

setWebSocketServer(wss);

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received');
  wss.close(() => {
    console.log('WebSocket server closed');
  });
  server.close(() => {
    console.log('Server closed');
    closeDb();
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received');
  wss.close(() => {
    console.log('WebSocket server closed');
  });
  server.close(() => {
    console.log('Server closed');
    closeDb();
    process.exit(0);
  });
});

export default app;
