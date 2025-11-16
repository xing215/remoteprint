import { Router, Response, Request } from 'express';
import { db } from '@/db/database';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';

const router: Router = Router();

// Session storage (in-memory for simplicity, can be moved to JSON file)
const sessions = new Map<string, {
  userId: string;
  email: string;
  expiresAt: number;
}>();

// Generate session token
const generateSessionToken = (): string => {
  return nanoid(32);
};

// Create session
const createSession = (userId: string, email: string): string => {
  const token = generateSessionToken();
  const expiresAt = Date.now() + (7 * 24 * 60 * 60 * 1000); // 7 days
  
  sessions.set(token, {
    userId,
    email,
    expiresAt
  });
  
  return token;
};

// Clear expired sessions
const clearExpiredSessions = () => {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (session.expiresAt < now) {
      sessions.delete(token);
    }
  }
};

// Clean up expired sessions every hour
setInterval(clearExpiredSessions, 60 * 60 * 1000);

/**
 * @route   POST /api/auth/login
 * @desc    Login user with email and password
 * @access  Public
 */
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ message: 'Please provide email and password' });
      return;
    }

    // Find user in database
    const users = db.getUsers();
    const user = users.find((u: any) => u.email === email);

    if (!user) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    // Verify password
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    // Get room details if user has roomId
    let roomData = null;
    if (user.roomId) {
      const room = db.getRoomById(user.roomId);
      if (room) {
        roomData = { _id: room._id, name: room.name };
      }
    }

    // Create session
    const token = createSession(user._id, user.email);

    // Return user data and token
    res.json({
      user: {
        _id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        roomId: roomData,
      },
      token,
      expiresIn: 7 * 24 * 60 * 60 * 1000 // 7 days in milliseconds
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login' });
  }
});

/**
 * @route   GET /api/auth/me
 * @desc    Get current user info
 * @access  Private
 */
router.get('/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      res.status(401).json({ message: 'Not authorized, no token' });
      return;
    }

    // Get session
    const session = sessions.get(token);

    if (!session || session.expiresAt < Date.now()) {
      if (session) sessions.delete(token);
      res.status(401).json({ message: 'Session expired' });
      return;
    }

    // Get user data
    const users = db.getUsers();
    const user = users.find((u: any) => u._id === session.userId);

    if (!user) {
      sessions.delete(token);
      res.status(401).json({ message: 'User not found' });
      return;
    }

    // Get room details
    let roomData = null;
    if (user.roomId) {
      const room = db.getRoomById(user.roomId);
      if (room) {
        roomData = { _id: room._id, name: room.name };
      }
    }

    res.json({
      _id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      roomId: roomData,
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post('/logout', async (req: Request, res: Response): Promise<void> => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (token) {
      sessions.delete(token);
    }

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ message: 'Server error during logout' });
  }
});

/**
 * @route   GET /api/auth/session
 * @desc    Verify session validity
 * @access  Private
 */
router.get('/session', async (req: Request, res: Response): Promise<void> => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      res.status(401).json({ valid: false, message: 'No token provided' });
      return;
    }

    const session = sessions.get(token);

    if (!session || session.expiresAt < Date.now()) {
      if (session) sessions.delete(token);
      res.status(401).json({ valid: false, message: 'Session expired' });
      return;
    }

    res.json({
      valid: true,
      expiresAt: session.expiresAt,
      userId: session.userId
    });
  } catch (error) {
    console.error('Session error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Export sessions for middleware use
export { sessions };
export default router;
