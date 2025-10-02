import express from 'express';
import cors from 'cors';
import SafetyBIDatabase from './db/database.js';
import FileScanner from './scanner/fileScanner.js';
import DocumentClassifier from './scanner/classifier.js';
import ExcelExtractor from './scanner/excelExtractor.js';

const app = express();
const PORT = 3000;

const db = new SafetyBIDatabase();
const scanner = new FileScanner();
const classifier = new DocumentClassifier();
const excelExtractor = new ExcelExtractor();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.post('/api/scan', async (req, res) => {
  try {
    const { path, options } = req.body;
    
    if (!path) {
      return res.status(400).json({ error: 'Path is required' });
    }

    console.log(`Starting scan of: ${path}`);
    
    const files = await scanner.scan(path, options);
    const corrections = db.getCorrections();
    const classified = classifier.classifyBatch(files, corrections);
    
    let insertedCount = 0;
    for (const file of classified) {
      try {
        const docId = db.insertDocument(file);
        
        if (file.file_type === 'xlsx' || file.file_type === 'xls') {
          const metrics = await excelExtractor.extractMetrics(file.filepath);
          for (const metric of metrics) {
            db.insertMetric({ ...metric, document_id: docId });
          }
        }
        
        insertedCount++;
      } catch (error) {
        console.error(`Error inserting ${file.filename}:`, error.message);
      }
    }

    res.json({
      success: true,
      scanned: files.length,
      inserted: insertedCount,
      stats: scanner.getStats(files)
    });

  } catch (error) {
    console.error('Scan error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/documents', (req, res) => {
  try {
    const documents = db.getAllDocuments();
    res.json(documents);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/corrections', (req, res) => {
  try {
    const { document_id, field_name, old_value, new_value } = req.body;
    
    const docs = db.getAllDocuments();
    const doc = docs.find(d => d.id === document_id);
    
    if (doc) {
      const pattern = classifier.applyUserCorrection(doc, new_value);
      db.saveCorrection({ document_id, field_name, old_value, new_value, pattern: pattern.pattern });
      db.updateDocumentCategory(document_id, new_value, true);
    }
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/metrics', (req, res) => {
  try {
    const metrics = db.getAllMetrics();
    res.json(metrics);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/stats', (req, res) => {
  try {
    const stats = db.getStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add near your other routes
app.get('/api/documents/export', async (req, res) => {
  try {
    const documents = database.getAllDocuments();
    
    // Convert to CSV
    const headers = 'Filename,Path,Category,ISO Clause,Confidence,File Type,Size,Modified Date\n';
    const rows = documents.map(doc => {
      return [
        `"${doc.filename}"`,
        `"${doc.path}"`,
        `"${doc.category || 'Unclassified'}"`,
        `"${doc.isoClause || ''}"`,
        doc.confidence || 0,
        doc.fileType || '',
        doc.size || 0,
        doc.modifiedDate || ''
      ].join(',');
    }).join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=documents.csv');
    res.send(headers + rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`SafetyBI Backend running on http://localhost:${PORT}`);
});