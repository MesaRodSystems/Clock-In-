const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const XLSX = require('xlsx');

const app = express();
const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

const DATA_FILE = path.join(__dirname, 'clockin-data.json');
const EXCEL_FILE = path.join(__dirname, 'clockin-data.xlsx');
const SELFIE_DIR = path.join(__dirname, 'public', 'selfies');
const DOWNLOAD_PASSWORD = "securepassword";

// Ensure selfies folder exists
if (!fs.existsSync(SELFIE_DIR)) fs.mkdirSync(SELFIE_DIR, { recursive: true });

// Multer setup for selfie uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, SELFIE_DIR),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Helper: get ISO week string, e.g., "2025-W36"
function getWeekString(date) {
  const d = new Date(date);
  const oneJan = new Date(d.getFullYear(),0,1);
  const numberOfDays = Math.floor((d - oneJan) / (24 * 60 * 60 * 1000));
  const week = Math.ceil((d.getDay() + 1 + numberOfDays) / 7);
  return `${d.getFullYear()}-W${week}`;
}

// Update Excel file function (weekly sheets)
function updateExcelFile(data) {
  const workbook = XLSX.utils.book_new();

  // Group data by week
  const groupedData = data.reduce((acc, entry) => {
    const weekStr = getWeekString(entry.date ? entry.date : new Date());
    if (!acc[weekStr]) acc[weekStr] = [];
    acc[weekStr].push({
      Name: entry.name,
      Date: entry.date,
      Time: entry.time,
      Location: entry.location
        ? `Lat: ${entry.location.latitude}, Long: ${entry.location.longitude}`
        : "N/A",
      Selfie: entry.selfie || "N/A"
    });
    return acc;
  }, {});

  Object.keys(groupedData).forEach(week => {
    const sheetData = groupedData[week];
    const worksheet = XLSX.utils.json_to_sheet([]);

    // Add headers
    worksheet['A1'] = { t: 's', v: 'Name' };
    worksheet['B1'] = { t: 's', v: 'Date' };
    worksheet['C1'] = { t: 's', v: 'Time' };
    worksheet['D1'] = { t: 's', v: 'Location' };
    worksheet['E1'] = { t: 's', v: 'Selfie' };

    // Fill rows
    sheetData.forEach((row, idx) => {
      const r = idx + 2;
      worksheet[`A${r}`] = { t: 's', v: row.Name };
      worksheet[`B${r}`] = { t: 's', v: row.Date };
      worksheet[`C${r}`] = { t: 's', v: row.Time };
      worksheet[`D${r}`] = { t: 's', v: row.Location };

      if (row.Selfie && row.Selfie.startsWith("http")) {
        worksheet[`E${r}`] = { t: 's', f: `HYPERLINK("${row.Selfie}", "View Selfie")` };
      } else {
        worksheet[`E${r}`] = { t: 's', v: row.Selfie || "N/A" };
      }
    });

    worksheet["!cols"] = [
      { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 40 }, { wch: 25 }
    ];

    const safeSheetName = week.replace(/[\\/:*?\[\]]/g, '-');
    XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName);
  });

  XLSX.writeFile(workbook, EXCEL_FILE);
}

// Employee clock-in
app.post('/clock-in', upload.single('selfie'), (req, res) => {
  console.log('Body:', req.body);
  console.log('File:', req.file);

  const { name, date, time, location } = req.body;
  const parsedLocation = location ? JSON.parse(location) : null;

  if (!name || !date || !time || !req.file) {
    return res.status(400).json({ error: 'Missing name, date, time, or selfie' });
  }

  const selfieUrl = `${BASE_URL}/selfies/${req.file.filename}`;
  const clockInEntry = { name, date, time, location: parsedLocation, selfie: selfieUrl };

  let clockInData = [];
  if (fs.existsSync(DATA_FILE)) {
    const rawData = fs.readFileSync(DATA_FILE, 'utf8');
    if (rawData) clockInData = JSON.parse(rawData);
  }

  clockInData.push(clockInEntry);
  fs.writeFileSync(DATA_FILE, JSON.stringify(clockInData, null, 2));

  updateExcelFile(clockInData);

  res.json({ message: 'Clock-in successful', data: clockInEntry });
});

// Admin: download Excel
app.post('/download-excel', (req, res) => {
  const { password } = req.body;
  if (password !== DOWNLOAD_PASSWORD) return res.status(403).json({ error: 'Invalid password' });

  if (fs.existsSync(EXCEL_FILE)) {
    res.download(EXCEL_FILE, 'clockin-data.xlsx');
  } else {
    res.status(404).send('Excel file not found.');
  }
});

// Admin: view JSON clock-in data
app.get('/api/clockin-data', (req, res) => {
  if (!fs.existsSync(DATA_FILE)) return res.json([]);
  const rawData = fs.readFileSync(DATA_FILE, 'utf8');
  try {
    const data = JSON.parse(rawData);
    const formatted = data.map(entry => ({
      ...entry,
      selfie: entry.selfie && !entry.selfie.startsWith("http") ? `${BASE_URL}${entry.selfie}` : entry.selfie
    }));
    res.json(formatted);
  } catch {
    res.status(500).json({ error: 'Error parsing JSON data' });
  }
});

app.listen(PORT, () => console.log(`Server running on ${BASE_URL}`));
