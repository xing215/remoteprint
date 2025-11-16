import { useState, useEffect } from 'react';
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

function ServerDashboard() {
  const { user, logout } = useAuthStore();
  const [files, setFiles] = useState<FileData[]>([]);

  useEffect(() => {
    fetchFiles();
    
    const socket = getSocket();
    if (socket && user?.roomId) {
      socket.emit('join-room', user.roomId);

      socket.on('file-uploaded', (file: FileData) => {
        setFiles((prev) => [file, ...prev]);
      });

      socket.on('file-updated', (updatedFile: FileData) => {
        setFiles((prev) =>
          prev.map((f) => (f._id === updatedFile._id ? updatedFile : f))
        );
      });
    }

    return () => {
      if (socket) {
        socket.off('file-uploaded');
        socket.off('file-updated');
      }
    };
  }, [user]);

  const fetchFiles = async () => {
    try {
      const res = await api.get('/files');
      setFiles(res.data);
    } catch (error) {
      console.error('Error fetching files:', error);
    }
  };

  const handlePrint = async (fileId: string) => {
    try {
      const res = await api.put(`/files/${fileId}/print`);
      const printContent = res.data.printContent;
      
      // Open print window
      const printWindow = window.open('', '_blank', 'width=800,height=600');
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Print Document</title>
              <style>
                body {
                  font-family: 'Courier New', monospace;
                  padding: 20px;
                  white-space: pre-wrap;
                  font-size: 12px;
                  line-height: 1.4;
                }
                @media print {
                  body {
                    padding: 0;
                  }
                }
              </style>
            </head>
            <body>${printContent}</body>
          </html>
        `);
        printWindow.document.close();
        
        // Trigger print dialog
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
        }, 250);
      }
      
      fetchFiles();
    } catch (error: any) {
      alert(error.response?.data?.message || 'Error printing file');
    }
  };

  const handleReject = async (fileId: string) => {
    try {
      await api.put(`/files/${fileId}/reject`);
      fetchFiles();
    } catch (error: any) {
      alert(error.response?.data?.message || 'Error rejecting file');
    }
  };

  const pendingFiles = files.filter((f) => f.status === 'pending');
  const processedFiles = files.filter((f) => f.status === 'printed' || f.status === 'rejected');

  return (
    <div className="min-h-screen bg-gray-100">
      <nav className="bg-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Server Dashboard</h1>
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
        {/* Pending Files */}
        <div className="bg-white rounded-lg shadow-md mb-6">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-800">
              Pending Files ({pendingFiles.length})
            </h2>
          </div>
          <div className="p-6">
            {pendingFiles.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No pending files</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">File Name</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Submitted</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {pendingFiles.map((file) => (
                      <tr key={file._id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{file.originalName}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">{file.clientId.name}</div>
                          <div className="text-xs text-gray-500">{file.clientId.email}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {new Date(file.createdAt).toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <button
                            onClick={() => handlePrint(file._id)}
                            className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600 mr-2"
                          >
                            Print
                          </button>
                          <button
                            onClick={() => handleReject(file._id)}
                            className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
                          >
                            Reject
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Processed Files */}
        <div className="bg-white rounded-lg shadow-md">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-800">
              Processed Files ({processedFiles.length})
            </h2>
          </div>
          <div className="p-6">
            {processedFiles.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No processed files</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">File Name</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Processed</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {processedFiles.map((file) => (
                      <tr key={file._id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{file.originalName}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">{file.clientId.name}</div>
                          <div className="text-xs text-gray-500">{file.clientId.email}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 rounded text-xs font-semibold ${
                            file.status === 'printed' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {file.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {file.processedAt ? new Date(file.processedAt).toLocaleString() : 'N/A'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {file.status === 'printed' && (
                            <button
                              onClick={() => handlePrint(file._id)}
                              className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
                            >
                              Reprint
                            </button>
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

export default ServerDashboard;
