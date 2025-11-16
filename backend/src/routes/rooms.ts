import { Router, Response } from 'express';
import { db } from '@/db/database';
import { AuthRequest, protect, authorize } from '@/middleware/auth-session';

const router: Router = Router();

// All routes are protected
router.use(protect);

// @route   GET /api/rooms
// @desc    Get all rooms
// @access  Private
router.get('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const rooms = db.getRooms().sort((a, b) => a.name.localeCompare(b.name));
    res.json(rooms);
  } catch (error) {
    next(error);
  }
});

// @route   GET /api/rooms/:id
// @desc    Get room by ID
// @access  Private
router.get('/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const room = db.getRoomById(req.params.id);
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }
    res.json(room);
  } catch (error) {
    next(error);
  }
});

// @route   POST /api/rooms
// @desc    Create a new room
// @access  Private/Admin
router.post('/', authorize('admin'), async (req: AuthRequest, res: Response, next) => {
  try {
    const { name } = req.body;

    const rooms = db.getRooms();
    const roomExists = rooms.find(r => r.name === name);
    if (roomExists) {
      return res.status(400).json({ message: 'Room already exists' });
    }

    const room = db.createRoom({ name });
    res.status(201).json(room);
  } catch (error) {
    next(error);
  }
});

// @route   PUT /api/rooms/:id
// @desc    Update room
// @access  Private/Admin
router.put('/:id', authorize('admin'), async (req: AuthRequest, res: Response, next) => {
  try {
    const { name } = req.body;

    const room = db.updateRoom(req.params.id, { name });
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    res.json(room);
  } catch (error) {
    next(error);
  }
});

// @route   DELETE /api/rooms/:id
// @desc    Delete room
// @access  Private/Admin
router.delete('/:id', authorize('admin'), async (req: AuthRequest, res: Response, next) => {
  try {
    // Check if any users are assigned to this room
    const users = db.getUsers().filter(u => u.roomId === req.params.id);
    if (users.length > 0) {
      return res.status(400).json({ 
        message: `Cannot delete room. ${users.length} user(s) are still assigned to this room.` 
      });
    }

    const deleted = db.deleteRoom(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Room not found' });
    }

    res.json({ message: 'Room removed' });
  } catch (error) {
    next(error);
  }
});

export default router;
