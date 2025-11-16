import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '@/db/database';
import { AuthRequest, protect, authorize } from '@/middleware/auth-session';

const router: Router = Router();

// All routes are protected and admin only
router.use(protect);
router.use(authorize('admin'));

// @route   GET /api/users
// @desc    Get all users
// @access  Private/Admin
router.get('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const users = db.getUsers().map(user => {
      const { password, ...userWithoutPassword } = user;
      let roomData = null;
      if (user.roomId) {
        const room = db.getRoomById(user.roomId);
        if (room) roomData = { _id: room._id, name: room.name };
      }
      return { ...userWithoutPassword, roomId: roomData };
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    res.json(users);
  } catch (error) {
    next(error);
  }
});

// @route   GET /api/users/:id
// @desc    Get user by ID
// @access  Private/Admin
router.get('/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const user = db.getUserById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    const { password, ...userWithoutPassword } = user;
    let roomData = null;
    if (user.roomId) {
      const room = db.getRoomById(user.roomId);
      if (room) roomData = { _id: room._id, name: room.name };
    }
    
    res.json({ ...userWithoutPassword, roomId: roomData });
  } catch (error) {
    next(error);
  }
});

// @route   POST /api/users
// @desc    Create a new user
// @access  Private/Admin
router.post('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const { email, password, name, role, roomId } = req.body;

    const userExists = db.getUserByEmail(email);
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = db.createUser({
      email,
      password: hashedPassword,
      name,
      role,
      roomId: role !== 'admin' ? roomId : undefined
    });

    const { password: _, ...userWithoutPassword } = user;
    let roomData = null;
    if (user.roomId) {
      const room = db.getRoomById(user.roomId);
      if (room) roomData = { _id: room._id, name: room.name };
    }
    
    res.status(201).json({ ...userWithoutPassword, roomId: roomData });
  } catch (error) {
    next(error);
  }
});

// @route   PUT /api/users/:id
// @desc    Update user
// @access  Private/Admin
router.put('/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const { email, name, role, roomId, password } = req.body;

    const user = db.getUserById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const updates: any = {
      email: email || user.email,
      name: name || user.name,
      role: role || user.role,
      roomId: role !== 'admin' ? roomId : undefined
    };
    
    if (password) {
      updates.password = await bcrypt.hash(password, 10);
    }

    const updatedUser = db.updateUser(req.params.id, updates);
    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { password: _, ...userWithoutPassword } = updatedUser;
    let roomData = null;
    if (updatedUser.roomId) {
      const room = db.getRoomById(updatedUser.roomId);
      if (room) roomData = { _id: room._id, name: room.name };
    }
    
    res.json({ ...userWithoutPassword, roomId: roomData });
  } catch (error) {
    next(error);
  }
});

// @route   DELETE /api/users/:id
// @desc    Delete user
// @access  Private/Admin
router.delete('/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const user = db.getUserById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    db.deleteUser(req.params.id);
    res.json({ message: 'User removed' });
  } catch (error) {
    next(error);
  }
});

export default router;
