# IRP5 PDF Protector

Bulk password-protect IRP5 tax documents using employee ID numbers.
Handles 500–1,000+ employees efficiently.

---

## ⚠️ Requirements — Install These First

### 1. Node.js (v18+)
Download: https://nodejs.org (choose LTS)

### 2. qpdf — The PDF encryption engine
This is the critical one. Without it, passwords won't work.

**Windows:**
- Download installer from: https://github.com/qpdf/qpdf/releases/latest
- Get the file named: `qpdf-XX.X.X-msvc64.exe`
- Run the installer
- ✅ During install, tick **"Add to PATH"**
- Restart your terminal/VS Code after installing

Verify it works — open Command Prompt and run:
```
qpdf --version
```
Should print something like: `qpdf version 11.9.0`

**Mac:**
```bash
brew install qpdf
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt install qpdf
```

---

## Setup

Open a terminal in the `pdf-protector` folder:

```bash
# Install all dependencies
cd server
npm install
```

In a second terminal:
```bash
cd client
npm install
```

---

## Running the App

**Terminal 1 — Backend:**
```bash
cd server
node index.js
```
You should see: `PDF Protector server running on port 3001`

**Terminal 2 — Frontend:**
```bash
cd client
npm start
```
Browser opens at: http://localhost:3000

Or on Windows just double-click: `start-windows.bat`

---

## How to Use

### Step 1 — Upload Excel
Your Excel must have these columns:
- `IDNumber` — employee SA ID number (this becomes the PDF password)
- `FileLocation` — exact PDF filename for that employee
- `EmailAddress`, `Surname`, `FristName` — optional but recommended

### Step 2 — Upload PDFs
Select all IRP5 PDF files. The filenames must exactly match the `FileLocation` column in Excel.

### Step 3 — Protect & Download
Click the button. A ZIP file downloads with all PDFs encrypted.

**Password:** Each employee opens their PDF using their ID number.
Example: employee with ID `6303210523082` → password is `6303210523082`

---

## Excel Format Example

| Surname | FristName | IDNumber | EmailAddress | FileLocation |
|---------|-----------|----------|--------------|-------------|
| SIKOBI | NOMA-INDIA FAITH | 6303210523082 | FaithS@nhbrc.org.za | 711072472320250200000000008252_NF_SIKOBI_IRP5IT3a_PRINT_ONLY.pdf |
| PUDI | KHOLOFELO PENELOPE | 7605040794082 | KholofeloP@nhbrc.org.za | 711072472320250200000000008253_KP_PUDI_IRP5IT3a_PRINT_ONLY.pdf |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| PDFs open without a password | `qpdf` is not installed or not in PATH — see Requirements above |
| "qpdf: command not found" | Install qpdf and make sure "Add to PATH" was ticked |
| All files show as "skipped" | PDF filenames don't match `FileLocation` column exactly |
| Server won't start on port 3001 | Another app is using that port — close it or change PORT in server/index.js |
| Browser shows "Network Error" | Make sure the server terminal is running (`node index.js`) |

