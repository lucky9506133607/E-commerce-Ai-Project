import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import http from 'http';
import { WebSocketServer } from 'ws';
import authRoutes from './routes/auth';
import sessionsRoutes from './routes/sessions';
import bugsRoutes from './routes/bugs';
import reportsRoutes from './routes/reports';
import settingsRoutes from './routes/settings';

const app = express();
const PORT = 3001;

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

// Serve screenshots as static files
app.use('/screenshots', express.static(path.join(__dirname, '..', 'screenshots')));

app.use('/api/auth', authRoutes);
app.use('/api/sessions', sessionsRoutes);
app.use('/api/bugs', bugsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/settings', settingsRoutes);

// Create HTTP server and attach WebSocket
const server = http.createServer(app);
let wss: WebSocketServer | null = null;

wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  console.log('WebSocket client connected');
  ws.on('close', () => console.log('WebSocket client disconnected'));
});

export function getWss(): WebSocketServer | null {
  return wss;
}

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`WebSocket running on ws://localhost:${PORT}`);
});
