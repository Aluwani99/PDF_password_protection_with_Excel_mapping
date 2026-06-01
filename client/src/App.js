import React, { useState, useRef, useCallback } from 'react';
import axios from 'axios';
import './App.css';

const API = 'http://localhost:3001/api';

export default function App() {
  const [excelFile, setExcelFile] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [pdfFiles, setPdfFiles] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState('');
  const [debugReport, setDebugReport] = useState(null);
  const [diagnosing, setDiagnosing] = useState(false);

  const excelInputRef = useRef();
  const pdfInputRef = useRef();

  const handleExcelDrop = useCallback(async (files) => {
    const file = files[0];
    if (!file || !file.name.match(/\.(xlsx|xls)$/i)) {
      setError('Please upload an Excel file (.xlsx or .xls)');
      return;
    }
    setError('');
    setExcelFile(file);
    const formData = new FormData();
    formData.append('excel', file);
    try {
      setProcessing(true);
      const { data } = await axios.post(`${API}/parse-excel`, formData);
      setEmployees(data.employees);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to parse Excel file');
    } finally {
      setProcessing(false);
    }
  }, []);

  const handlePdfDrop = useCallback((files) => {
    const pdfs = Array.from(files).filter(f => f.name.endsWith('.pdf'));
    if (pdfs.length === 0) { setError('Please upload PDF files'); return; }
    setError('');
    setPdfFiles(pdfs);
    setDebugReport(null);
  }, []);

  const handleDiagnose = async () => {
    if (pdfFiles.length === 0 || employees.length === 0) return;
    setDiagnosing(true);
    setDebugReport(null);
    try {
      const formData = new FormData();
      formData.append('employeeData', JSON.stringify(employees));
      for (const pdf of pdfFiles.slice(0, 20)) formData.append('pdfs', pdf);
      const { data } = await axios.post(`${API}/debug-match`, formData);
      setDebugReport(data);
    } catch (err) {
      setError('Diagnose failed: ' + (err.message || 'unknown error'));
    } finally {
      setDiagnosing(false);
    }
  };

  const handleProcess = async () => {
    if (pdfFiles.length === 0 || employees.length === 0) return;
    setProcessing(true);
    setProgress(0);
    setError('');
    const formData = new FormData();
    formData.append('employeeData', JSON.stringify(employees));
    for (const pdf of pdfFiles) formData.append('pdfs', pdf);
    try {
      const response = await axios.post(`${API}/protect-pdfs`, formData, {
        responseType: 'blob',
        onUploadProgress: (e) => setProgress(Math.round((e.loaded / e.total) * 60)),
        onDownloadProgress: (e) => setProgress(60 + Math.round((e.loaded / (e.total || 1)) * 40)),
      });
      const resultsHeader = response.headers['x-process-results'];
      if (resultsHeader) {
        try { setResults(JSON.parse(decodeURIComponent(resultsHeader))); } catch {}
      }
      const url = URL.createObjectURL(new Blob([response.data], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'protected_irp5_documents.zip'; a.click();
      URL.revokeObjectURL(url);
      setProgress(100);
    } catch (err) {
      if (err.response?.data) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed.results?.skipped?.length > 0) {
            const skippedNames = parsed.results.skipped.slice(0, 5).map(s => s.file).join(', ');
            setError(`No matches found. Your PDF filenames don't match the FileLocation column in Excel. First few uploaded: ${skippedNames}. Click "Diagnose" to see details.`);
          } else {
            setError(parsed.error || 'Processing failed');
          }
        } catch { setError('Processing failed'); }
      } else {
        setError(err.message || 'Processing failed');
      }
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    setExcelFile(null);
    setEmployees([]);
    setPdfFiles([]);
    setProcessing(false);
    setProgress(0);
    setResults(null);
    setError('');
    setDebugReport(null);
  };

  const matchedCount = pdfFiles.filter(f => {
    const empFiles = employees.map(e => e.fileLocation.toLowerCase().trim());
    return empFiles.includes(f.name.toLowerCase().trim());
  }).length;

  // Determine if each section is ready
  const excelReady = excelFile !== null && employees.length > 0;
  const pdfsReady = pdfFiles.length > 0;
  const readyToProcess = excelReady && pdfsReady && matchedCount > 0;

  return (
    <div className="app">
      <div className="bg-grid" />
      <header className="header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-icon">🔐</span>
            <div>
              <h1>IRP5 PDF Protector</h1>
              <p>NHBRC – Password‑protect employee tax documents</p>
            </div>
          </div>
          <div className="header-badge">NHBRC Internal Tool</div>
        </div>
      </header>

      <main className="main">
        {error && (
          <div className="alert alert-error">
            <span>⚠</span>
            <span>{error}</span>
            <button className="alert-close" onClick={() => setError('')}>×</button>
          </div>
        )}

        {/* Three‑column section layout */}
        <div className="three-sections">
          {/* Section 1: Excel Upload */}
          <div className={`section-card ${excelReady ? 'section-ready' : ''}`}>
            <div className="section-header">
              <span className="section-icon">📊</span>
              <h2>1. Employee Excel</h2>
            </div>
            <div className="section-body">
              {!excelFile ? (
                <div
                  className={`dropzone ${dragOver === 'excel' ? 'dragover' : ''}`}
                  onDragOver={e => { e.preventDefault(); setDragOver('excel'); }}
                  onDragLeave={() => setDragOver('')}
                  onDrop={e => { e.preventDefault(); setDragOver(''); handleExcelDrop(e.dataTransfer.files); }}
                  onClick={() => excelInputRef.current.click()}
                >
                  <input ref={excelInputRef} type="file" accept=".xlsx,.xls" hidden onChange={e => handleExcelDrop(e.target.files)} />
                  <div className="drop-content">
                    <div className="drop-icon">📂</div>
                    <p className="drop-main">Drop Excel file here or click</p>
                    <p className="drop-sub">.xlsx or .xls with <code>IDNumber</code> & <code>FileLocation</code></p>
                  </div>
                </div>
              ) : (
                <div className="ready-status">
                  <span className="status-icon">✅</span>
                  <div>
                    <strong>{excelFile.name}</strong>
                    <p>{employees.length} employees loaded</p>
                    <button className="btn-small" onClick={() => { setExcelFile(null); setEmployees([]); }}>Change</button>
                  </div>
                </div>
              )}
              {processing && <div className="spinner-small" />}
            </div>
          </div>

          {/* Section 2: PDF Upload */}
          <div className={`section-card ${pdfsReady ? 'section-ready' : ''}`}>
            <div className="section-header">
              <span className="section-icon">📄</span>
              <h2>2. IRP5 PDFs</h2>
            </div>
            <div className="section-body">
              {pdfFiles.length === 0 ? (
                <div
                  className={`dropzone ${dragOver === 'pdfs' ? 'dragover' : ''}`}
                  onDragOver={e => { e.preventDefault(); setDragOver('pdfs'); }}
                  onDragLeave={() => setDragOver('')}
                  onDrop={e => { e.preventDefault(); setDragOver(''); handlePdfDrop(e.dataTransfer.files); }}
                  onClick={() => pdfInputRef.current.click()}
                >
                  <input ref={pdfInputRef} type="file" accept=".pdf" multiple hidden onChange={e => handlePdfDrop(e.target.files)} />
                  <div className="drop-content">
                    <div className="drop-icon">📁</div>
                    <p className="drop-main">Drop PDFs here or click</p>
                    <p className="drop-sub">Select multiple .pdf files</p>
                  </div>
                </div>
              ) : (
                <div className="ready-status">
                  <span className="status-icon">✅</span>
                  <div>
                    <strong>{pdfFiles.length} PDFs uploaded</strong>
                    <p>{matchedCount} matched to Excel • {pdfFiles.length - matchedCount} unmatched</p>
                    <button className="btn-small" onClick={() => { setPdfFiles([]); setDebugReport(null); }}>Clear</button>
                  </div>
                </div>
              )}
              {pdfFiles.length > 0 && matchedCount === 0 && (
                <div className="warning-note">
                  ⚠️ No filename matches – run diagnosis below.
                </div>
              )}
              {pdfFiles.length > 0 && employees.length > 0 && (
                <button className="btn-diagnose" onClick={handleDiagnose} disabled={diagnosing}>
                  {diagnosing ? 'Checking...' : '🔍 Diagnose Filename Matching'}
                </button>
              )}
              {debugReport && (
                <div className="debug-report">
                  <div className="debug-summary">
                    <span>Checked {debugReport.uploadedFiles} →</span>
                    <span className="matched-count">{debugReport.matches} matched</span>
                    <span className="skipped-count">{debugReport.uploadedFiles - debugReport.matches} unmatched</span>
                  </div>
                  <div className="debug-table-wrap">
                    <table className="debug-table">
                      <thead>
                        <tr><th>PDF Filename</th><th>Match?</th><th>Excel Entry</th></tr>
                      </thead>
                      <tbody>
                        {debugReport.details.map((d, i) => (
                          <tr key={i} className={d.matched ? 'row-ok' : 'row-fail'}>
                            <td className="mono small">{d.uploadedFilename}</td>
                            <td>{d.matched ? '✅' : '❌'}</td>
                            <td className="mono small">{d.excelEntry || (d.closestExcelKey ? `Close: ${d.closestExcelKey}` : 'Not found')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Process & Download */}
          <div className={`section-card ${readyToProcess ? 'section-ready' : ''}`}>
            <div className="section-header">
              <span className="section-icon">⚡</span>
              <h2>3. Protect & Download</h2>
            </div>
            <div className="section-body">
              {!results ? (
                <>
                  <div className="stats">
                    <div className="stat"><span className="stat-num">{employees.length}</span><label>Employees</label></div>
                    <div className="stat"><span className="stat-num">{pdfFiles.length}</span><label>PDFs</label></div>
                    <div className="stat"><span className="stat-num">{matchedCount}</span><label>Will be protected</label></div>
                  </div>
                  {processing ? (
                    <div className="progress-block">
                      <div className="progress-label">{progress}%</div>
                      <div className="progress-bar"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
                      <p>Encrypting {matchedCount} documents...</p>
                    </div>
                  ) : (
                    <button
                      className="btn-primary"
                      onClick={handleProcess}
                      disabled={!readyToProcess}
                    >
                      🔐 Protect PDFs & Download ZIP
                    </button>
                  )}
                  {!readyToProcess && employees.length > 0 && pdfFiles.length > 0 && matchedCount === 0 && (
                    <div className="info-note">
                      💡 No matching PDF filenames. Use the diagnose button above to check.
                    </div>
                  )}
                </>
              ) : (
                <div className="results-block">
                  <h3>✅ Processing Complete</h3>
                  <div className="results-grid">
                    <div className="result-stat green"><span>{results.success?.length || 0}</span><label>Protected</label></div>
                    <div className="result-stat orange"><span>{results.skipped?.length || 0}</span><label>Skipped</label></div>
                    <div className="result-stat red"><span>{results.failed?.length || 0}</span><label>Failed</label></div>
                  </div>
                  {results.skipped?.length > 0 && (
                    <details><summary>Skipped files ({results.skipped.length})</summary>
                      <ul>{results.skipped.slice(0, 30).map((s, i) => <li key={i}>{s.file}</li>)}</ul>
                    </details>
                  )}
                  <button className="btn-secondary" onClick={reset}>Process Another Batch</button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Employee preview table (optional) */}
        {employees.length > 0 && (
          <div className="table-panel">
            <h3>Loaded Employees ({employees.length}) – Preview (first 10)</h3>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>#</th><th>Full Name</th><th>ID Number (Password)</th><th>Email</th><th>FileLocation in Excel</th></tr>
                </thead>
                <tbody>
                  {employees.slice(0, 10).map((emp, i) => (
                    <tr key={i}>
                      <td>{i+1}</td><td>{emp.fullName}</td><td className="mono">{emp.idNumber}</td><td>{emp.email}</td><td className="mono small">{emp.fileLocation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <footer className="footer">
        <p>NHBRC IRP5 PDF Protector · Password = Employee ID Number · Powered by qpdf AES‑256</p>
      </footer>
    </div>
  );
}