import { Router, Response } from 'express';
import { db } from '@/db/database';
import { AuthRequest, protect, authorize } from '@/middleware/auth-session';

const router: Router = Router();

// All routes are protected
router.use(protect);

// @route   GET /api/files
// @desc    Get files based on user role
// @access  Private
router.get('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const user = req.user!;
    let files = db.getFiles();

    if (user.role === 'admin') {
      // Admin sees all files
    } else if (user.role === 'server') {
      // Server sees files in their room
      files = files.filter(f => f.roomId === user.roomId);
    } else {
      // Client sees only their files
      files = files.filter(f => f.clientId === user._id);
    }

    // Populate client, room, and processedBy info
    const populatedFiles = files.map(file => {
      const client = db.getUserById(file.clientId);
      const room = db.getRoomById(file.roomId);
      const processor = file.processedBy ? db.getUserById(file.processedBy) : null;

      return {
        ...file,
        clientId: client ? { _id: client._id, name: client.name, email: client.email } : null,
        roomId: room ? { _id: room._id, name: room.name } : null,
        processedBy: processor ? { _id: processor._id, name: processor.name } : undefined
      };
    });

    // Sort: servers see oldest pending first, others see newest first
    if (user.role === 'server') {
      populatedFiles.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
    } else {
      populatedFiles.sort((a, b) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }

    res.json(populatedFiles);
  } catch (error) {
    next(error);
  }
});

// @route   POST /api/files/upload
// @desc    Upload file content as text
// @access  Private/Client
router.post('/upload', authorize('client'), async (req: AuthRequest, res: Response, next) => {
  try {
    const { originalName, content } = req.body;

    if (!originalName || !content) {
      return res.status(400).json({ message: 'Original name and content are required' });
    }

    const user = req.user!;

    if (!user.roomId) {
      return res.status(400).json({ message: 'User is not assigned to a room' });
    }

    const file = db.createFile({
      originalName,
      content,
      clientId: user._id,
      roomId: user.roomId,
      status: 'pending'
    });

    // Populate for response
    const client = db.getUserById(file.clientId);
    const room = db.getRoomById(file.roomId);

    const populatedFile = {
      ...file,
      clientId: client ? { _id: client._id, name: client.name, email: client.email } : null,
      roomId: room ? { _id: room._id, name: room.name } : null
    };

    // Emit socket event to room
    const io = req.app.get('io');
    io.to(`room-${user.roomId}`).emit('file-uploaded', populatedFile);

    res.status(201).json(populatedFile);
  } catch (error) {
    next(error);
  }
});

// @route   PUT /api/files/:id/print
// @desc    Print file with header
// @access  Private/Server
router.put('/:id/print', authorize('server'), async (req: AuthRequest, res: Response, next) => {
  try {
    const file = db.getFileById(req.params.id);
    
    if (!file) {
      return res.status(404).json({ message: 'File not found' });
    }

    if (file.roomId !== req.user!.roomId) {
      return res.status(403).json({ message: 'Not authorized to access this file' });
    }

    if (file.status !== 'pending' && file.status !== 'printed') {
      return res.status(400).json({ message: 'File cannot be printed' });
    }

    // Get room and client info for header
    const room = db.getRoomById(file.roomId);
    const client = db.getUserById(file.clientId);

    // Prepare print content with header
    const printHeader = `${'='.repeat(60)}\nROOM: ${room?.name || 'Unknown'}\nCLIENT: ${client?.name || 'Unknown'} (${client?.email || 'Unknown'})\nFILE: ${file.originalName}\nDATE: ${new Date().toLocaleString()}\n${'='.repeat(60)}\n\n`;
    const printContent = printHeader + file.content;

    // In a real implementation, send to printer here

    // Update file status
    const updatedFile = db.updateFile(req.params.id, {
      status: 'printed',
      processedBy: req.user!._id,
      processedAt: new Date().toISOString()
    });

    if (!updatedFile) {
      return res.status(404).json({ message: 'File not found' });
    }

    // Populate for response
    const processor = db.getUserById(updatedFile.processedBy!);
    const populatedFile = {
      ...updatedFile,
      clientId: client ? { _id: client._id, name: client.name, email: client.email } : null,
      roomId: room ? { _id: room._id, name: room.name } : null,
      processedBy: processor ? { _id: processor._id, name: processor.name } : undefined
    };

    // Emit socket event
    const io = req.app.get('io');
    io.to(`room-${file.roomId}`).emit('file-updated', populatedFile);

    // Return the formatted content for browser printing
    res.json({ ...populatedFile, printContent });
  } catch (error) {
    next(error);
  }
});

// @route   PUT /api/files/:id/reject
// @desc    Reject file
// @access  Private/Server
router.put('/:id/reject', authorize('server'), async (req: AuthRequest, res: Response, next) => {
  try {
    const file = db.getFileById(req.params.id);
    
    if (!file) {
      return res.status(404).json({ message: 'File not found' });
    }

    if (file.roomId !== req.user!.roomId) {
      return res.status(403).json({ message: 'Not authorized to access this file' });
    }

    if (file.status !== 'pending') {
      return res.status(400).json({ message: 'File is not in pending status' });
    }

    const updatedFile = db.updateFile(req.params.id, {
      status: 'rejected',
      processedBy: req.user!._id,
      processedAt: new Date().toISOString()
    });

    if (!updatedFile) {
      return res.status(404).json({ message: 'File not found' });
    }

    // Populate for response
    const client = db.getUserById(updatedFile.clientId);
    const room = db.getRoomById(updatedFile.roomId);
    const processor = db.getUserById(updatedFile.processedBy!);

    const populatedFile = {
      ...updatedFile,
      clientId: client ? { _id: client._id, name: client.name, email: client.email } : null,
      roomId: room ? { _id: room._id, name: room.name } : null,
      processedBy: processor ? { _id: processor._id, name: processor.name } : undefined
    };

    // Emit socket event
    const io = req.app.get('io');
    io.to(`room-${file.roomId}`).emit('file-updated', populatedFile);

    res.json(populatedFile);
  } catch (error) {
    next(error);
  }
});

// @route   PUT /api/files/:id/resend
// @desc    Resend file (reset to pending)
// @access  Private/Client
router.put('/:id/resend', authorize('client'), async (req: AuthRequest, res: Response, next) => {
  try {
    const file = db.getFileById(req.params.id);
    
    if (!file) {
      return res.status(404).json({ message: 'File not found' });
    }

    if (file.clientId !== req.user!._id) {
      return res.status(403).json({ message: 'Not authorized to access this file' });
    }

    if (file.status === 'pending') {
      return res.status(400).json({ message: 'File is already pending' });
    }

    const updatedFile = db.updateFile(req.params.id, {
      status: 'pending',
      processedBy: undefined,
      processedAt: undefined
    });

    if (!updatedFile) {
      return res.status(404).json({ message: 'File not found' });
    }

    // Populate for response
    const client = db.getUserById(updatedFile.clientId);
    const room = db.getRoomById(updatedFile.roomId);

    const populatedFile = {
      ...updatedFile,
      clientId: client ? { _id: client._id, name: client.name, email: client.email } : null,
      roomId: room ? { _id: room._id, name: room.name } : null
    };

    // Emit socket event
    const io = req.app.get('io');
    io.to(`room-${file.roomId}`).emit('file-updated', populatedFile);

    res.json(populatedFile);
  } catch (error) {
    next(error);
  }
});

// @route   PUT /api/files/:id/cancel
// @desc    Cancel file
// @access  Private/Client
router.put('/:id/cancel', authorize('client'), async (req: AuthRequest, res: Response, next) => {
  try {
    const file = db.getFileById(req.params.id);
    
    if (!file) {
      return res.status(404).json({ message: 'File not found' });
    }

    if (file.clientId !== req.user!._id) {
      return res.status(403).json({ message: 'Not authorized to access this file' });
    }

    if (file.status !== 'pending') {
      return res.status(400).json({ message: 'Can only cancel pending files' });
    }

    const updatedFile = db.updateFile(req.params.id, {
      status: 'cancelled'
    });

    if (!updatedFile) {
      return res.status(404).json({ message: 'File not found' });
    }

    // Populate for response
    const client = db.getUserById(updatedFile.clientId);
    const room = db.getRoomById(updatedFile.roomId);

    const populatedFile = {
      ...updatedFile,
      clientId: client ? { _id: client._id, name: client.name, email: client.email } : null,
      roomId: room ? { _id: room._id, name: room.name } : null
    };

    // Emit socket event
    const io = req.app.get('io');
    io.to(`room-${file.roomId}`).emit('file-updated', populatedFile);

    res.json(populatedFile);
  } catch (error) {
    next(error);
  }
});

export default router;
