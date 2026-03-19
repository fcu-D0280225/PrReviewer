import { Router } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { indexDocument, listDocuments, deleteDocument } from '../services/ragService.js';

const router = Router();

const ACCEPTED_MIMETYPES = new Set([
  'text/markdown',
  'text/plain',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.split('.').pop().toLowerCase();
    if (ACCEPTED_MIMETYPES.has(file.mimetype) || ['md', 'txt', 'pdf', 'docx'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('只接受 .md、.txt、.pdf、.docx 檔案'));
    }
  },
});

async function extractFileText(file) {
  const ext = file.originalname.split('.').pop().toLowerCase();
  if (ext === 'pdf') {
    const { text } = await extractText(new Uint8Array(file.buffer), { mergePages: true });
    return text;
  }
  if (ext === 'docx') {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return result.value;
  }
  return file.buffer.toString('utf-8');
}

// GET /api/documents
router.get('/', async (_req, res) => {
  const documents = await listDocuments();
  res.json({ documents });
});

// POST /api/documents
router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const text = await extractFileText(req.file);
  const result = await indexDocument(req.file.originalname, text);
  res.json({ ok: true, ...result });
});

// DELETE /api/documents/:filename
router.delete('/:filename', async (req, res) => {
  await deleteDocument(decodeURIComponent(req.params.filename));
  res.json({ ok: true });
});

export default router;
