// FileUploadForm.js
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import './FileUploadForm.css';

const FileUploadForm = () => {
  const [collections, setCollections] = useState([]);
  const [selectedCollection, setSelectedCollection] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [files, setFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({});
  const [completedUploads, setCompletedUploads] = useState(new Set());

  // Fetch existing collections from Qdrant
  useEffect(() => {
    fetchCollections();
  }, []);

  const fetchCollections = async () => {
    try {
      const response = await axios.get('http://localhost:6333/collections');
      if (response.data.result && response.data.result.collections) {
        setCollections(response.data.result.collections);
      }
    } catch (error) {
      console.error('Error fetching collections:', error);
      toast.error('Failed to fetch collections');
    }
  };

  const handleFileChange = (event) => {
    const selectedFiles = Array.from(event.target.files);
    addFiles(selectedFiles);
  };

  const addFiles = (newFiles) => {
    const validFiles = newFiles.filter(file => {
      const isValidType = file.type === 'text/vtt' || 
                         file.name.toLowerCase().endsWith('.srt') || 
                         file.name.toLowerCase().endsWith('.vtt');
      
      if (!isValidType) {
        toast.error(`${file.name} is not a valid subtitle file (.srt or .vtt)`);
        return false;
      }
      
      // Check for duplicates
      const isDuplicate = files.some(existingFile => 
        existingFile.name === file.name && existingFile.size === file.size
      );
      
      if (isDuplicate) {
        toast.warning(`${file.name} is already added`);
        return false;
      }
      
      return true;
    });

    if (validFiles.length > 0) {
      setFiles(prev => [...prev, ...validFiles]);
      setCompletedUploads(new Set());
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFiles = Array.from(e.dataTransfer.files);
      addFiles(droppedFiles);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleCollectionChange = (event) => {
    const value = event.target.value;
    if (value === 'create-new') {
      setIsCreatingNew(true);
      setSelectedCollection('');
    } else {
      setIsCreatingNew(false);
      setSelectedCollection(value);
      setNewCollectionName('');
    }
  };

  const removeFile = (index) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
    setUploadProgress(prev => {
      const newProgress = { ...prev };
      delete newProgress[index];
      return newProgress;
    });
    setCompletedUploads(prev => {
      const newSet = new Set(prev);
      newSet.delete(index);
      return newSet;
    });
    
    // Reset file input if no files left
    if (files.length === 1) {
      const fileInput = document.getElementById('file-input');
      if (fileInput) fileInput.value = '';
    }
  };

  const removeAllFiles = () => {
    setFiles([]);
    setUploadProgress({});
    setCompletedUploads(new Set());
    const fileInput = document.getElementById('file-input');
    if (fileInput) fileInput.value = '';
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Updated handleSubmit function for batch upload
  const handleSubmit = async (event) => {
    event.preventDefault();
    
    if (files.length === 0) {
      toast.error('Please select files to upload');
      return;
    }

    const collectionName = isCreatingNew ? newCollectionName : selectedCollection;
    
    if (!collectionName) {
      toast.error('Please select or enter a collection name');
      return;
    }

    setIsLoading(true);
    setUploadProgress({});
    setCompletedUploads(new Set());

    // Create FormData with all files at once
    const formData = new FormData();
    files.forEach(file => {
      formData.append('files', file); // Use 'files' to match backend
    });
    formData.append('collectionName', collectionName);

    try {
      // Set all files as uploading
      const initialProgress = {};
      files.forEach((_, index) => {
        initialProgress[index] = 'uploading';
      });
      setUploadProgress(initialProgress);

      const response = await axios.post('http://localhost:5000/api/index/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data.success === true || response.data.success === 'partial') {
        // Handle successful uploads
        if (response.data.results) {
          response.data.results.forEach((result) => {
            const fileIndex = files.findIndex(f => f.name === result.filename);
            if (fileIndex !== -1) {
              setUploadProgress(prev => ({ ...prev, [fileIndex]: 'success' }));
              setCompletedUploads(prev => new Set(prev).add(fileIndex));
            }
          });
        }

        // Handle errors
        if (response.data.errors) {
          response.data.errors.forEach((error) => {
            const errorIndex = files.findIndex(f => f.name === error.filename);
            if (errorIndex !== -1) {
              setUploadProgress(prev => ({ ...prev, [errorIndex]: 'error' }));
            }
          });
        }

        const successful = response.data.successful || 0;
        const failed = response.data.failed || 0;

        if (successful > 0) {
          toast.success(`${successful} file(s) uploaded successfully!`);
        }
        if (failed > 0) {
          toast.warning(`${failed} file(s) failed to upload`);
        }

        // Refresh collections list
        fetchCollections();

        // Reset form after a delay if all uploads were successful
        if (failed === 0) {
          setTimeout(() => {
            setFiles([]);
            setSelectedCollection('');
            setNewCollectionName('');
            setIsCreatingNew(false);
            setUploadProgress({});
            setCompletedUploads(new Set());
            const fileInput = document.getElementById('file-input');
            if (fileInput) fileInput.value = '';
          }, 2000);
        }
      } else {
        throw new Error(response.data.error || 'Upload failed');
      }
    } catch (error) {
      console.error('Upload error:', error);
      
      // Mark all files as error
      const errorProgress = {};
      files.forEach((_, index) => {
        errorProgress[index] = 'error';
      });
      setUploadProgress(errorProgress);

      toast.error(`Failed to upload files: ${error.response?.data?.error || error.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const getTotalFiles = () => files.length;
  const getCompletedCount = () => completedUploads.size;
  const getUploadingCount = () => Object.values(uploadProgress).filter(status => status === 'uploading').length;
  const getErrorCount = () => Object.values(uploadProgress).filter(status => status === 'error').length;

  const isFormValid = files.length > 0 && (selectedCollection || newCollectionName);
  const allUploadsComplete = files.length > 0 && completedUploads.size === files.length;

  return (
    <div className="upload-page">
      <div className="upload-container">
        {/* Header */}
        <div className="upload-header">
          <div className="header-icon">
            <svg className="upload-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <h1 className="header-title">Brew your Subtitles with ChaiCode!</h1>
          <p className="header-subtitle">Drop in your subtitles — we'll index them for you.</p>
        </div>

        {/* Main Form Card */}
        <div className="upload-form-container">
          <form onSubmit={handleSubmit} className="upload-form">
            {/* Collection Selection */}
            <div className="form-group">
              <label htmlFor="collection-select" className="form-label">
                <svg className="label-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Collection
              </label>
              <div className="select-wrapper">
                <select
                  id="collection-select"
                  value={isCreatingNew ? 'create-new' : selectedCollection}
                  onChange={handleCollectionChange}
                  className="form-control select-control"
                >
                  <option value="">Choose a collection</option>
                  {collections.map((collection) => (
                    <option key={collection.name} value={collection.name}>
                      {collection.name}
                    </option>
                  ))}
                  <option value="create-new">+ Create New Collection</option>
                </select>
                <div className="select-arrow">
                  <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>

            {/* New Collection Name Input */}
            {isCreatingNew && (
              <div className="form-group new-collection-group">
                <label htmlFor="new-collection-name" className="form-label">
                  New Collection Name
                </label>
                <input
                  type="text"
                  id="new-collection-name"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="Enter collection name"
                  className="form-control"
                />
              </div>
            )}

            {/* File Upload Area */}
            <div className="form-group">
              <label className="form-label">
                <svg className="label-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Upload Files {files.length > 0 && `(${files.length} selected)`}
              </label>
              
              {files.length === 0 ? (
                <div
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  className={`file-upload-area ${dragActive ? 'drag-active' : ''}`}
                >
                  <input
                    type="file"
                    id="file-input"
                    onChange={handleFileChange}
                    accept=".srt,.vtt"
                    multiple
                    className="file-input-hidden"
                  />
                  <div className="upload-content">
                    <div className="upload-icon-wrapper">
                      <svg className="upload-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                    </div>
                    <div className="upload-text">
                      <p className="upload-primary-text">
                        {dragActive ? 'Drop your files here' : 'Drop files here or click to browse'}
                      </p>
                      <p className="upload-secondary-text">Supports .srt and .vtt files • Multiple files allowed</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="files-container">
                  <div className="files-header">
                    <span className="files-count">{files.length} file{files.length !== 1 ? 's' : ''} selected</span>
                    <button
                      type="button"
                      onClick={removeAllFiles}
                      className="clear-all-btn"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="files-list">
                    {files.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="file-preview">
                        <div className="file-info">
                          <div className={`file-icon-wrapper ${uploadProgress[index] || ''}`}>
                            {uploadProgress[index] === 'uploading' ? (
                              <div className="spinner file-spinner"></div>
                            ) : uploadProgress[index] === 'success' ? (
                              <svg className="file-icon success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                              </svg>
                            ) : uploadProgress[index] === 'error' ? (
                              <svg className="file-icon error" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            ) : (
                              <svg className="file-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            )}
                          </div>
                          <div className="file-details">
                            <p className="file-name">{file.name}</p>
                            <p className="file-size">{formatFileSize(file.size)}</p>
                            {uploadProgress[index] && (
                              <p className={`file-status ${uploadProgress[index]}`}>
                                {uploadProgress[index] === 'uploading' ? 'Uploading...' :
                                 uploadProgress[index] === 'success' ? 'Uploaded successfully' :
                                 uploadProgress[index] === 'error' ? 'Upload failed' : ''}
                              </p>
                            )}
                          </div>
                        </div>
                        {!isLoading && (
                          <button
                            type="button"
                            onClick={() => removeFile(index)}
                            className="file-remove-btn"
                          >
                            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  
                  {/* Add more files button */}
                  {!isLoading && (
                    <div className="add-more-files">
                      <input
                        type="file"
                        id="additional-files-input"
                        onChange={handleFileChange}
                        accept=".srt,.vtt"
                        multiple
                        style={{ display: 'none' }}
                      />
                      <button
                        type="button"
                        onClick={() => document.getElementById('additional-files-input').click()}
                        className="add-more-btn"
                      >
                        <svg className="btn-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                        Add More Files
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading || !isFormValid}
              className={`submit-btn ${
                allUploadsComplete ? 'success' : 
                isLoading ? 'loading' : 
                !isFormValid ? 'disabled' : ''
              }`}
            >
              {allUploadsComplete ? (
                <>
                  <svg className="btn-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  All Files Uploaded!
                </>
              ) : isLoading ? (
                <>
                  <div className="spinner"></div>
                  Uploading {getUploadingCount()} of {getTotalFiles()} files...
                </>
              ) : (
                <>
                  <svg className="btn-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  Upload & Index {files.length > 0 ? `(${files.length} files)` : ''}
                </>
              )}
            </button>

            {/* Progress indicator when uploading */}
            {isLoading && (
              <div className="progress-container">
                <div className="progress-info">
                  <span className="progress-label">
                    Processing files... {getCompletedCount()}/{getTotalFiles()} completed
                    {getErrorCount() > 0 && `, ${getErrorCount()} failed`}
                  </span>
                  <span className="progress-status">
                    {((getCompletedCount() / getTotalFiles()) * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="progress-bar">
                  <div 
                    className="progress-fill" 
                    style={{ 
                      width: `${(getCompletedCount() / getTotalFiles()) * 100}%`,
                      transition: 'width 0.3s ease'
                    }}
                  ></div>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

export default FileUploadForm;