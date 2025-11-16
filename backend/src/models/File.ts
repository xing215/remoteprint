import mongoose, { Document, Schema } from 'mongoose';

export type FileStatus = 'pending' | 'printed' | 'rejected' | 'cancelled';

export interface IFile extends Document {
  originalName: string;
  content: string;
  clientId: mongoose.Types.ObjectId;
  roomId: mongoose.Types.ObjectId;
  status: FileStatus;
  processedBy?: mongoose.Types.ObjectId;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const fileSchema = new Schema<IFile>(
  {
    originalName: {
      type: String,
      required: true
    },
    content: {
      type: String,
      required: true
    },
    clientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'printed', 'rejected', 'cancelled'],
      default: 'pending'
    },
    processedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    processedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

// Indexes for efficient queries
fileSchema.index({ roomId: 1, status: 1, createdAt: 1 });
fileSchema.index({ clientId: 1, createdAt: -1 });

export default mongoose.model<IFile>('File', fileSchema);
