import { useState, useEffect } from 'react';
import './App.css';

const API_URL = 'http://localhost:3000/api';

function App() {
  const [view, setView] = useState('dashboard');
  const [stats, setStats] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [scanPath, setScanPath] = useState('C:/dev');

  useEffect(() => {
    loadStats();
    loadDocuments();
    loadMetrics();
  }, []);

  const loadStats = async () => {
    try {
      const res = await fetch(`${API_URL}/stats`);
      const data = await res.json();
      setStats(data);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const loadDocuments = async () => {
    try {
      const res = await fetch(`${API_URL}/documents`);
      const data = await res.json();
      setDocuments(data);
    } catch (error) {
      console.error('Error loading documents:', error);
    }
  };

  const loadMetrics = async () => {
    try {
      const res = await fetch(`${API_URL}/metrics`);
      const data = await res.json();
      setMetrics(data);
    } catch (error) {
      console.error('Error loading metrics:', error);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await fetch(`${API_URL}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: scanPath, options: { recursive: true, maxDepth: 10 } })
      });
      const data = await res.json();
      alert(`Scan complete! Found ${data.scanned} files, classified ${data.inserted}`);
      loadStats();
      loadDocuments();
      loadMetrics();
    } catch (error) {
      alert('Scan failed: ' + error.message);
    } finally {
      setScanning(false);
    }
  };

  const handleCorrection = async (docId, newCategory) => {
    try {
      const doc = documents.find(d => d.id === docId);
      await fetch(`${API_URL}/corrections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document_id: docId,
          field_name: 'category',
          old_value: doc.category,
          new_value: newCategory
        })
      });
      loadDocuments();
    } catch (error) {
      alert('Error saving correction: ' + error.message);
    }
  };

  return (
    <div className="app">
      <header>
        <h1>SafetyBI Lite</h1>
        <nav>
          <button onClick={() => setView('dashboard')} className={view === 'dashboard' ? 'active' : ''}>Dashboard</button>
          <button onClick={() => setView('scan')} className={view === 'scan' ? 'active' : ''}>Scan</button>
          <button onClick={() => setView('documents')} className={view === 'documents' ? 'active' : ''}>Documents</button>
          <button onClick={() => setView('metrics')} className={view === 'metrics' ? 'active' : ''}>Metrics</button>
        </nav>
      </header>

      <main>
        {view === 'dashboard' && <DashboardView stats={stats} />}
        {view === 'scan' && <ScanView scanPath={scanPath} setScanPath={setScanPath} scanning={scanning} onScan={handleScan} />}
        {view === 'documents' && <DocumentsView documents={documents} onCorrection={handleCorrection} />}
        {view === 'metrics' && <MetricsView metrics={metrics} />}
      </main>
    </div>
  );
}

function DashboardView({ stats }) {
  if (!stats) return <div>Loading...</div>;

  return (
    <div className="dashboard">
      <h2>Dashboard</h2>
      <div className="stats-grid">
        <div className="stat-card">
          <h3>Total Documents</h3>
          <div className="stat-value">{stats.totalDocuments}</div>
        </div>
        <div className="stat-card">
          <h3>Metrics Extracted</h3>
          <div className="stat-value">{stats.totalMetrics}</div>
        </div>
        <div className="stat-card">
          <h3>Open Gaps</h3>
          <div className="stat-value">{stats.openGaps}</div>
        </div>
      </div>

      <div className="section">
        <h3>Documents by Category</h3>
        <table>
          <thead>
            <tr><th>Category</th><th>Count</th></tr>
          </thead>
          <tbody>
            {stats.documentsByCategory.map(cat => (
              <tr key={cat.category}><td>{cat.category}</td><td>{cat.count}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ScanView({ scanPath, setScanPath, scanning, onScan }) {
  return (
    <div className="scan-view">
      <h2>Scan Files</h2>
      <div className="scan-form">
        <label>
          Target Path:
          <input type="text" value={scanPath} onChange={(e) => setScanPath(e.target.value)} disabled={scanning} />
        </label>
        <button onClick={onScan} disabled={scanning} className="primary">
          {scanning ? 'Scanning...' : 'Start Scan'}
        </button>
      </div>
    </div>
  );
}

function DocumentsView({ documents, onCorrection }) {
  const [editingDoc, setEditingDoc] = useState(null);
  const categories = ['Policy', 'Risk Assessment', 'Incident Report', 'Training', 'Audit', 'Procedure', 'Safety Metrics'];

  return (
    <div className="documents-view">
      <h2>Documents ({documents.length})</h2>
      <table>
        <thead>
          <tr><th>Filename</th><th>Category</th><th>ISO 45001</th><th>Confidence</th><th>Actions</th></tr>
        </thead>
        <tbody>
          {documents.map(doc => (
            <tr key={doc.id}>
              <td title={doc.filepath}>{doc.filename}</td>
              <td>
                {editingDoc === doc.id ? (
                  <select defaultValue={doc.category} onBlur={(e) => { onCorrection(doc.id, e.target.value); setEditingDoc(null); }} autoFocus>
                    {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                ) : (
                  doc.category || 'Unclassified'
                )}
              </td>
              <td>{doc.iso45001_clause}</td>
              <td>{(doc.confidence * 100).toFixed(0)}%</td>
              <td><button onClick={() => setEditingDoc(doc.id)} className="small">Edit</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetricsView({ metrics }) {
  return (
    <div className="metrics-view">
      <h2>Safety Metrics ({metrics.length})</h2>
      <table>
        <thead>
          <tr><th>Type</th><th>Value</th><th>Source</th><th>Sheet</th></tr>
        </thead>
        <tbody>
          {metrics.map(m => (
            <tr key={m.id}>
              <td>{m.metric_type}</td>
              <td><strong>{m.metric_value}</strong></td>
              <td>{m.filename}</td>
              <td>{m.source_sheet}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default App;