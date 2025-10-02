import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

class SafetyBIDatabase {
  constructor(dataDir = './data') {
    this.dataDir = dataDir;
    this.files = {
      documents: join(dataDir, 'documents.json'),
      metrics: join(dataDir, 'metrics.json'),
      training: join(dataDir, 'training.json'),
      gaps: join(dataDir, 'gaps.json'),
      corrections: join(dataDir, 'corrections.json')
    };
    
    this.initDatabase();
  }

  initDatabase() {
    // Create data directory if it doesn't exist
    if (!existsSync(this.dataDir)) {
      mkdirSync(this.dataDir, { recursive: true });
    }

    // Initialize empty JSON files if they don't exist
    Object.entries(this.files).forEach(([key, filepath]) => {
      if (!existsSync(filepath)) {
        writeFileSync(filepath, JSON.stringify([]), 'utf8');
      }
    });
  }

  readData(type) {
    try {
      const data = readFileSync(this.files[type], 'utf8');
      return JSON.parse(data);
    } catch (error) {
      console.error(`Error reading ${type}:`, error.message);
      return [];
    }
  }

  writeData(type, data) {
    try {
      writeFileSync(this.files[type], JSON.stringify(data, null, 2), 'utf8');
    } catch (error) {
      console.error(`Error writing ${type}:`, error.message);
    }
  }

  // Documents
  insertDocument(doc) {
    const documents = this.readData('documents');
    const id = Date.now();
    const newDoc = {
      id,
      ...doc,
      scanned_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    documents.push(newDoc);
    this.writeData('documents', documents);
    return id;
  }

  getAllDocuments() {
    return this.readData('documents');
  }

  getDocumentsByCategory(category) {
    const documents = this.readData('documents');
    return documents.filter(d => d.category === category);
  }

  updateDocumentCategory(id, category, userCorrected = true) {
    const documents = this.readData('documents');
    const doc = documents.find(d => d.id === id);
    if (doc) {
      doc.category = category;
      doc.user_corrected = userCorrected;
      doc.updated_at = new Date().toISOString();
      this.writeData('documents', documents);
    }
  }

  // Metrics
  insertMetric(metric) {
    const metrics = this.readData('metrics');
    const id = Date.now() + Math.random();
    const newMetric = {
      id,
      ...metric,
      extracted_at: new Date().toISOString()
    };
    metrics.push(newMetric);
    this.writeData('metrics', metrics);
    return id;
  }

  getAllMetrics() {
    const metrics = this.readData('metrics');
    const documents = this.readData('documents');
    
    return metrics.map(m => ({
      ...m,
      filename: documents.find(d => d.id === m.document_id)?.filename,
      filepath: documents.find(d => d.id === m.document_id)?.filepath
    }));
  }

  getMetricsByType(type) {
    const metrics = this.getAllMetrics();
    return metrics.filter(m => m.metric_type === type);
  }

  // Training Records
  insertTrainingRecord(record) {
    const training = this.readData('training');
    const id = Date.now() + Math.random();
    const newRecord = {
      id,
      ...record,
      extracted_at: new Date().toISOString()
    };
    training.push(newRecord);
    this.writeData('training', training);
    return id;
  }

  getExpiringTraining(daysThreshold = 30) {
    const training = this.readData('training');
    return training.filter(t => 
      t.days_until_expiry <= daysThreshold && t.days_until_expiry > 0
    );
  }

  // Compliance Gaps
  insertGap(gap) {
    const gaps = this.readData('gaps');
    const id = Date.now() + Math.random();
    const newGap = {
      id,
      ...gap,
      status: 'open',
      identified_at: new Date().toISOString()
    };
    gaps.push(newGap);
    this.writeData('gaps', gaps);
    return id;
  }

  getAllGaps() {
    const gaps = this.readData('gaps');
    return gaps.filter(g => g.status === 'open');
  }

  resolveGap(id) {
    const gaps = this.readData('gaps');
    const gap = gaps.find(g => g.id === id);
    if (gap) {
      gap.status = 'resolved';
      gap.resolved_at = new Date().toISOString();
      this.writeData('gaps', gaps);
    }
  }

  // User Corrections
  saveCorrection(correction) {
    const corrections = this.readData('corrections');
    const id = Date.now() + Math.random();
    const newCorrection = {
      id,
      ...correction,
      corrected_at: new Date().toISOString()
    };
    corrections.push(newCorrection);
    this.writeData('corrections', corrections);
    return id;
  }

  getCorrections() {
    return this.readData('corrections');
  }

  // Statistics
  getStats() {
    const documents = this.readData('documents');
    const metrics = this.readData('metrics');
    const gaps = this.readData('gaps');

    const byCategory = documents.reduce((acc, doc) => {
      const cat = doc.category || 'Unclassified';
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    const categoryArray = Object.entries(byCategory).map(([category, count]) => ({
      category,
      count
    }));

    return {
      totalDocuments: documents.length,
      documentsByCategory: categoryArray,
      totalMetrics: metrics.length,
      openGaps: gaps.filter(g => g.status === 'open').length
    };
  }

  close() {
    // No-op for JSON files
  }
}

export default SafetyBIDatabase;