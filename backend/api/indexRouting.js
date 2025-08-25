import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { initIndexing } from '../services/indexService.js';

const router = express.Router();

const upload = multer({ dest: 'uploads/' });

router.post('/upload', upload.array('files', 100), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      throw new Error('No files uploaded');
    }

    const collectionName = req.body.collectionName || 'default-collection';
    const results = [];
    const errors = [];

    for (const file of req.files) {
      try {
        const ext = path.extname(file.originalname).toLowerCase();
        const typedPath = ext ? `${file.path}${ext}` : file.path;

        fs.renameSync(file.path, typedPath);

        console.log('📩 Processing file:', {
          original: file.originalname,
          savedAs: typedPath,
          mime: file.mimetype,
          size: file.size
        });

        await initIndexing(typedPath, collectionName);

        fs.unlinkSync(typedPath);

        results.push({
          filename: file.originalname,
          success: true,
          message: 'File indexed successfully'
        });

      } catch (fileError) {
        console.error(`Error processing file ${file.originalname}:`, fileError);
        
        const ext = path.extname(file.originalname).toLowerCase();
        const typedPath = ext ? `${file.path}${ext}` : file.path;
        if (fs.existsSync(typedPath)) {
          fs.unlinkSync(typedPath);
        }

        errors.push({
          filename: file.originalname,
          success: false,
          error: fileError.message
        });
      }
    }

    const response = {
      totalFiles: req.files.length,
      successful: results.length,
      failed: errors.length,
      results: results,
      errors: errors
    };

    if (errors.length === req.files.length) {
      res.status(500).json({ success: false, ...response });
    } else if (errors.length > 0) {
      res.status(207).json({ success: 'partial', ...response });
    } else {
      res.json({ success: true, ...response });
    }

  } catch (error) {
    console.error('Upload batch error:', error);
    
    if (req.files) {
      req.files.forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
    }
    
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router