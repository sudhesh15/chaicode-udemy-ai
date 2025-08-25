import 'dotenv/config';
import express from 'express';
import cors from 'cors';

import indexRoutes from './api/indexRouting.js';
import chatRoutes from './api/chatRouting.js';

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/index', indexRoutes);
app.use('/api/chat', chatRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
