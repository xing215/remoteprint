import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import bcrypt from 'bcryptjs';
import { db } from '@/db/database';
import authRoutes from '@/routes/auth-simple';
import userRoutes from '@/routes/users';
import roomRoutes from '@/routes/rooms';
import fileRoutes from '@/routes/files';
import { errorHandler } from '@/middleware/errorHandler';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  }
});

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Make io accessible to routes
app.set('io', io);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/files', fileRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling
app.use(errorHandler);

// Socket.io connection
io.on('connection', (socket) => {

  socket.on('join-room', (roomId: string) => {
    socket.join(`room-${roomId}`);
  });

  socket.on('disconnect', () => {
  });
});

const PORT = process.env.PORT || 5000;

// Initialize default admin
const initializeDefaultAdmin = async () => {
  try {
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@remoteprint.local';
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const adminName = process.env.ADMIN_NAME || 'Administrator';

    // Check if admin exists
    const adminExists = db.getUserByEmail(adminEmail);
    
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash(adminPassword, 10);
      db.createUser({
        email: adminEmail,
        password: hashedPassword,
        name: adminName,
        role: 'admin'
      });
    }
  } catch (error) {
    console.error('Error initializing admin:', error);
  }
};

// Start server
const startServer = async () => {
  try {
    
    // Initialize default admin
    await initializeDefaultAdmin();
    
    httpServer.listen(PORT, () => {
    });
  } catch (error) {
    console.error('Server start error:', error);
    process.exit(1);
  }
};

startServer();

export { io };
