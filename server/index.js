require('express-async-errors');
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const xlsx = require('xlsx');
const archiver = require('archiver');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const app = express();
app.use(cors());
app.use(express.json());

// ----- USE ABSOLUTE PATH TO qpdf -----
// Adjust this if your qpdf is installed elsewhere
const QPDF_PATH = 'C:\\Program Files\\qpdf\\bin\\qpdf.exe';

const UPLOAD_DIR = path.join(os.tmpdir(), 'pdf-protector-uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}_${file.originalname}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }
});

// Check if qpdf exists at the hardcoded path
function isQpdfAvailable() {
  try {
    require('child_process').execSync(`"${QPDF_PATH}" --version`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// Parse Excel
app.post('/api/parse-excel', upload.single('excel'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No Excel file uploaded' });

  const workbook = xlsx.readFile(req.file.path);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = xlsx.utils.sheet_to_json(sheet, { defval: '' });

  const employees = rows.map(row => {
    const n = {};
    for (const k of Object.keys(row)) n[k.trim()] = String(row[k]).trim();
    return n;
  });

  const keys = Object.keys(employees[0] || {});
  const findCol = (...candidates) =>
    keys.find(k => candidates.some(c => k.toLowerCase().replace(/\s/g,'').includes(c.toLowerCase().replace(/\s/g,''))));

  const idCol = findCol('IDNumber', 'idnumber', 'id_number', 'id');
  const emailCol = findCol('EmailAddress', 'email');
  const fileCol = findCol('FileLocation', 'filelocation', 'filename', 'file');
  const surnameCol = findCol('Surname', 'lastname');
  const firstnameCol = findCol('FristName', 'FirstName', 'firstname');

  if (!idCol || !fileCol) {
    fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: `Cannot find required columns. Found: ${keys.join(', ')}` });
  }

  const parsed = employees
    .filter(e => e[idCol] && e[fileCol])
    .map(e => ({
      idNumber: e[idCol],
      email: e[emailCol] || '',
      fileLocation: e[fileCol],
      surname: e[surnameCol] || '',
      firstName: e[firstnameCol] || '',
      fullName: `${e[firstnameCol] || ''} ${e[surnameCol] || ''}`.trim()
    }));

  fs.unlink(req.file.path, () => {});
  res.json({ employees: parsed, total: parsed.length });
});

// Encrypt a single PDF using qpdf with absolute path
async function encryptPdf(inputPath, outputPath, password) {
  await execFileAsync(QPDF_PATH, [
    '--encrypt', password, password, '256',
    '--',
    inputPath,
    outputPath
  ]);
}

// Main: protect PDFs
app.post('/api/protect-pdfs', upload.array('pdfs', 2000), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No PDF files uploaded' });
  }

  // Check qpdf availability early
  if (!isQpdfAvailable()) {
    return res.status(500).json({ 
      error: `qpdf not found at ${QPDF_PATH}. Please verify the path or reinstall qpdf.`
    });
  }

  let employeeMap;
  try {
    employeeMap = JSON.parse(req.body.employeeData);
  } catch {
    return res.status(400).json({ error: 'Invalid employee data' });
  }

  // Build lookup: original filename (lowercase) -> employee
  const lookup = {};
  for (const emp of employeeMap) {
    lookup[emp.fileLocation.trim().toLowerCase()] = emp;
  }

  const results = { success: [], failed: [], skipped: [] };
  const processedPDFs = [];
  const tempOutputs = [];

  for (const file of req.files) {
    const originalName = file.originalname.trim();
    const employee = lookup[originalName.toLowerCase()];

    if (!employee) {
      results.skipped.push({ file: originalName, reason: 'No matching employee in Excel' });
      fs.unlink(file.path, () => {});
      continue;
    }

    const outputPath = path.join(UPLOAD_DIR, `encrypted_${Date.now()}_${Math.random().toString(36).slice(2)}.pdf`);
    tempOutputs.push(outputPath);

    try {
      await encryptPdf(file.path, outputPath, employee.idNumber);
      processedPDFs.push({ filename: originalName, filePath: outputPath });
      results.success.push({
        file: originalName,
        employee: employee.fullName,
        idNumber: employee.idNumber,
        email: employee.email
      });
    } catch (err) {
      console.error(`Encryption failed for ${originalName}:`, err.message);
      results.failed.push({ file: originalName, reason: err.message });
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    }

    fs.unlink(file.path, () => {});
  }

  if (processedPDFs.length === 0) {
    return res.status(400).json({ error: 'No PDFs could be processed', results });
  }

  // Stream ZIP
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="protected_irp5_documents.zip"');
  res.setHeader('X-Process-Results', encodeURIComponent(JSON.stringify(results)));

  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.on('error', err => { throw err; });
  archive.pipe(res);

  for (const { filename, filePath } of processedPDFs) {
    archive.file(filePath, { name: filename });
  }

  await archive.finalize();

  // Cleanup
  res.on('finish', () => {
    for (const f of tempOutputs) fs.unlink(f, () => {});
  });
});

// Health check
app.get('/api/health', (req, res) => {
  const qpdfOk = isQpdfAvailable();
  res.json({ 
    status: qpdfOk ? 'ok' : 'qpdf missing',
    qpdf: qpdfOk,
    message: qpdfOk ? 'Ready' : `qpdf not found at ${QPDF_PATH}`
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`PDF Protector server running on port ${PORT}`));

// DEBUG endpoint
app.post('/api/debug-match', upload.array('pdfs', 50), (req, res) => {
  let employeeMap = [];
  try { employeeMap = JSON.parse(req.body.employeeData); } catch {}

  const lookup = {};
  for (const emp of employeeMap) {
    lookup[emp.fileLocation.trim().toLowerCase()] = emp.fileLocation;
  }

  const report = (req.files || []).map(file => {
    const name = file.originalname;
    const key = name.trim().toLowerCase();
    const match = lookup[key];
    fs.unlink(file.path, () => {});
    return {
      uploadedFilename: name,
      matched: !!match,
      excelEntry: match || null,
      closestExcelKey: !match ? Object.keys(lookup).find(k => k.replace(/[^a-z0-9]/g,'') === key.replace(/[^a-z0-9]/g,'')) || null : null
    };
  });

  res.json({
    excelEntries: employeeMap.length,
    uploadedFiles: report.length,
    matches: report.filter(r => r.matched).length,
    details: report
  });
});