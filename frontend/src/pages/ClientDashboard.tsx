import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { getSocket } from '../lib/socket';
import api from '../lib/axios';

interface FileData {
  _id: string;
  originalName: string;
  content: string;
  status: 'pending' | 'printed' | 'rejected' | 'cancelled';
  clientId: { _id: string; name: string; email: string };
  roomId: { _id: string; name: string };
  processedBy?: { _id: string; name: string };
  processedAt?: string;
  createdAt: string;
}

function ClientDashboard() {
  const { user, logout } = useAuthStore();
  const [files, setFiles] = useState<FileData[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchFiles();
    
    const socket = getSocket();
    if (socket && user?.roomId) {
      socket.emit('join-room', user.roomId);

      socket.on('file-updated', (updatedFile: FileData) => {
        setFiles((prev) =>
          prev.map((f) => (f._id === updatedFile._id ? updatedFile : f))
        );
      });
    }

    return () => {
      if (socket) {
        socket.off('file-updated');
      }
    };
  }, [user]);

  const fetchFiles = async () => {
    setLoading(true);
    try {
      const res = await api.get('/files');
      setFiles(res.data);
    } catch (error) {
      console.error('Error fetching files:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);

    try {
      // Read file as text
      const reader = new FileReader();
      reader.onload = async (event) => {
        const content = event.target?.result as string;
        
        try {
          await api.post('/files/upload', {
            originalName: file.name,
            content: content
          });
          fetchFiles();
          if (fileInputRef.current) {
            fileInputRef.current.value = '';
          }
        } catch (error: any) {
          alert(error.response?.data?.message || 'Error uploading file');
        } finally {
          setUploading(false);
        }
      };
      
      reader.onerror = () => {
        alert('Error reading file');
        setUploading(false);
      };
      
      reader.readAsText(file);
    } catch (error: any) {
      alert('Error reading file');
      setUploading(false);
    }
  };

  const handleResend = async (fileId: string) => {
    try {
      await api.put(`/files/${fileId}/resend`);
      fetchFiles();
    } catch (error: any) {
      alert(error.response?.data?.message || 'Error resending file');
    }
  };

  const handleCancel = async (fileId: string) => {
    if (!confirm('Are you sure you want to cancel this file?')) return;
    try {
      await api.put(`/files/${fileId}/cancel`);
      fetchFiles();
    } catch (error: any) {
      alert(error.response?.data?.message || 'Error cancelling file');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <nav className="bg-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Client Dashboard</h1>
            <p className="text-sm text-gray-600">Room: {user?.roomId?.name || 'N/A'}</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-gray-600">Welcome, {user?.name}</span>
            <button
              onClick={logout}
              className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Upload Section */}
        <div className="bg-white rounded-lg shadow-md mb-6 p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Upload File</h2>
          <div className="flex items-center gap-4">
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileUpload}
              className="flex-1 px-4 py-2 border border-gray-300 rounded"
              disabled={uploading}
              title="Select a file to upload"
            />
            <span className="text-sm text-gray-500">
              {uploading ? 'Uploading...' : 'Any file will be read as text'}
            </span>
          </div>
        </div>

        {/* Files List */}
        <div className="bg-white rounded-lg shadow-md">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-800">
              My Files ({files.length})
            </h2>
          </div>
          <div className="p-6">
            {files.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No files uploaded yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">File Name</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Uploaded</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {files.map((file) => (
                      <tr key={file._id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{file.originalName}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 rounded text-xs font-semibold ${
                            file.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                            file.status === 'printed' ? 'bg-green-100 text-green-800' :
                            file.status === 'rejected' ? 'bg-red-100 text-red-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {file.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {new Date(file.createdAt).toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {file.status === 'pending' ? (
                            <button
                              onClick={() => handleCancel(file._id)}
                              className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
                            >
                              Cancel
                            </button>
                          ) : file.status !== 'cancelled' ? (
                            <button
                              onClick={() => handleResend(file._id)}
                              className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
                            >
                              Resend
                            </button>
                          ) : (
                            <span className="text-gray-400 text-sm">No actions</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ClientDashboard;
