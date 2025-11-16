import { Router, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from '@/db/database';
import { AuthRequest, protect } from '@/middleware/auth';

const router: Router = Router();

// Generate JWT token
const generateToken = (id: string): string => {
  const secret = process.env.JWT_SECRET || 'secret';
  return jwt.sign({ id }, secret, { expiresIn: '7d' } as any);
};

// Registration is disabled - admin creates all users

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Check for user
    const user = db.getUserByEmail(email);
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Get room details if user has roomId
    let roomData = null;
    if (user.roomId) {
      const room = db.getRoomById(user.roomId);
      if (room) {
        roomData = { _id: room._id, name: room.name };
      }
    }

    const token = generateToken(user._id);

    res.json({
      _id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      roomId: roomData,
      token
    });
  } catch (error) {
    next(error);
  }
});

// @route   GET /api/auth/me
// @desc    Get current user
// @access  Private
router.get('/me', protect, async (req: AuthRequest, res: Response, next) => {
  try {
    const user = db.getUserById(req.user?._id!);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get room details
    let roomData = null;
    if (user.roomId) {
      const room = db.getRoomById(user.roomId);
      if (room) {
        roomData = { _id: room._id, name: room.name };
      }
    }

    const { password, ...userWithoutPassword } = user;
    res.json({
      ...userWithoutPassword,
      roomId: roomData
    });
  } catch (error) {
    next(error);
  }
});

export default router;
