import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const USERS_FILE = path.join(__dirname, 'users.json');
const ROOMS_FILE = path.join(__dirname, 'rooms.json');
const FILES_FILE = path.join(__dirname, 'files.json');

export interface User {
  _id: string;
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'server' | 'client';
  roomId?: string;
  createdAt: string;
}

export interface Room {
  _id: string;
  name: string;
  createdAt: string;
}

export interface File {
  _id: string;
  originalName: string;
  content: string;
  clientId: string;
  roomId: string;
  status: 'pending' | 'printed' | 'rejected' | 'cancelled';
  processedBy?: string;
  processedAt?: string;
  createdAt: string;
}

class JSONDatabase {
  private users: User[] = [];
  private rooms: Room[] = [];
  private files: File[] = [];

  constructor() {
    this.initializeDatabase();
  }

  private initializeDatabase(): void {
    // Load or create users
    this.users = this.loadOrCreateFile<User>(USERS_FILE, []);
    
    // Load or create rooms
    this.rooms = this.loadOrCreateFile<Room>(ROOMS_FILE, []);
    
    // Load or create files
    this.files = this.loadOrCreateFile<File>(FILES_FILE, []);

    // Ensure root admin exists
    this.ensureRootAdmin();
  }

  private loadOrCreateFile<T>(filePath: string, defaultValue: T[]): T[] {
    try {
      if (fs.existsSync(filePath)) {
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(fileContent);
        return Array.isArray(parsed) ? parsed : defaultValue;
      }
    } catch (error) {
      console.error(`Error loading ${filePath}:`, error);
    }
    
    // File doesn't exist or is corrupted - create it
    this.saveFile(filePath, defaultValue);
    return defaultValue;
  }

  private saveFile<T>(filePath: string, data: T[]): void {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (error) {
      console.error(`Error saving ${filePath}:`, error);
      throw new Error(`Failed to save data to ${filePath}`);
    }
  }

  private saveUsers(): void {
    this.saveFile(USERS_FILE, this.users);
  }

  private saveRooms(): void {
    this.saveFile(ROOMS_FILE, this.rooms);
  }

  private saveFiles(): void {
    this.saveFile(FILES_FILE, this.files);
  }

  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  private async ensureRootAdmin(): Promise<void> {
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@remoteprint.local';
    
    // Check if admin with this email already exists
    const existingAdmin = this.users.find(u => u.email === adminEmail);
    
    if (existingAdmin) {
      return;
    }
    
    // Check if any admin user exists
    const anyAdmin = this.users.find(u => u.role === 'admin');
    
    // Create admin only if no admin exists or no users at all
    if (!anyAdmin || this.users.length === 0) {
      const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
      const adminName = process.env.ADMIN_NAME || 'Administrator';

      
      const hashedPassword = await bcrypt.hash(adminPassword, 10);
      const newUser: User = {
        email: adminEmail,
        password: hashedPassword,
        name: adminName,
        role: 'admin',
        _id: this.generateId(),
        createdAt: new Date().toISOString()
      };
      this.users.push(newUser);
      this.saveUsers();
      
    }
  }

  // Recover database files if missing or corrupted
  public async recoverDatabase(): Promise<void> {
    
    // Check and recover users.json
    if (!fs.existsSync(USERS_FILE)) {
      this.users = [];
      this.saveUsers();
      await this.ensureRootAdmin();
    }
    
    // Check and recover rooms.json
    if (!fs.existsSync(ROOMS_FILE)) {
      this.rooms = [];
      this.saveRooms();
    }
    
    // Check and recover files.json
    if (!fs.existsSync(FILES_FILE)) {
      this.files = [];
      this.saveFiles();
    }
    
  }

  // Users
  getUsers(): User[] {
    return this.users;
  }

  getUserById(id: string): User | undefined {
    return this.users.find(u => u._id === id);
  }

  getUserByEmail(email: string): User | undefined {
    return this.users.find(u => u.email === email);
  }

  createUser(user: Omit<User, '_id' | 'createdAt'>): User {
    // Check for duplicate email
    const existingUser = this.users.find(u => u.email === user.email);
    if (existingUser) {
      throw new Error(`User with email '${user.email}' already exists`);
    }
    
    const newUser: User = {
      ...user,
      _id: this.generateId(),
      createdAt: new Date().toISOString()
    };
    this.users.push(newUser);
    this.saveUsers();
    return newUser;
  }

  updateUser(id: string, updates: Partial<User>): User | null {
    const index = this.users.findIndex(u => u._id === id);
    if (index === -1) return null;
    
    this.users[index] = { ...this.users[index], ...updates };
    this.saveUsers();
    return this.users[index];
  }

  deleteUser(id: string): boolean {
    const index = this.users.findIndex(u => u._id === id);
    if (index === -1) return false;
    
    this.users.splice(index, 1);
    this.saveUsers();
    
    // Check if no users left - recreate root admin
    if (this.users.length === 0) {
      this.ensureRootAdmin();
    }
    
    return true;
  }

  // Rooms
  getRooms(): Room[] {
    return this.rooms;
  }

  getRoomById(id: string): Room | undefined {
    return this.rooms.find(r => r._id === id);
  }

  createRoom(room: Omit<Room, '_id' | 'createdAt'>): Room {
    // Check for duplicate room name
    const existingRoom = this.rooms.find(r => r.name.toLowerCase() === room.name.toLowerCase());
    if (existingRoom) {
      throw new Error(`Room with name '${room.name}' already exists`);
    }
    
    const newRoom: Room = {
      ...room,
      _id: this.generateId(),
      createdAt: new Date().toISOString()
    };
    this.rooms.push(newRoom);
    this.saveRooms();
    return newRoom;
  }

  updateRoom(id: string, updates: Partial<Room>): Room | null {
    const index = this.rooms.findIndex(r => r._id === id);
    if (index === -1) return null;
    
    this.rooms[index] = { ...this.rooms[index], ...updates };
    this.saveRooms();
    return this.rooms[index];
  }

  deleteRoom(id: string): boolean {
    const index = this.rooms.findIndex(r => r._id === id);
    if (index === -1) return false;
    
    this.rooms.splice(index, 1);
    this.saveRooms();
    return true;
  }

  // Files
  getFiles(): File[] {
    return this.files;
  }

  getFileById(id: string): File | undefined {
    return this.files.find(f => f._id === id);
  }

  getFilesByClientId(clientId: string): File[] {
    return this.files.filter(f => f.clientId === clientId);
  }

  getFilesByRoomId(roomId: string): File[] {
    return this.files.filter(f => f.roomId === roomId);
  }

  createFile(file: Omit<File, '_id' | 'createdAt'>): File {
    const newFile: File = {
      ...file,
      _id: this.generateId(),
      createdAt: new Date().toISOString()
    };
    this.files.push(newFile);
    this.saveFiles();
    return newFile;
  }

  updateFile(id: string, updates: Partial<File>): File | null {
    const index = this.files.findIndex(f => f._id === id);
    if (index === -1) return null;
    
    this.files[index] = { ...this.files[index], ...updates };
    this.saveFiles();
    return this.files[index];
  }

  deleteFile(id: string): boolean {
    const index = this.files.findIndex(f => f._id === id);
    if (index === -1) return false;
    
    this.files.splice(index, 1);
    this.saveFiles();
    return true;
  }

  // Clear all data
  clearAllData(): void {
    this.users = [];
    this.rooms = [];
    this.files = [];
    this.saveUsers();
    this.saveRooms();
    this.saveFiles();
  }

  // Reset to default (keep admin user)
  async resetToDefault(adminUser: Omit<User, '_id' | 'createdAt'>): Promise<void> {
    this.users = [];
    this.rooms = [];
    this.files = [];
    this.createUser(adminUser);
    this.saveRooms();
    this.saveFiles();
  }
}

export const db = new JSONDatabase();
