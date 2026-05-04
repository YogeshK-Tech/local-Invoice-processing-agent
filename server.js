require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const moment = require('moment');
const cors = require('cors');

const { processOCR } = require('./utils/ocr');
const { extractStructuredData } = require('./utils/llm');
const { pushToGoogleSheets } = require('./utils/sheets');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Add CORS headers for mobile
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    if (req.method === 'OPTIONS') {
        res.sendStatus(200);
    } else {
        next();
    }
});

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// In-memory storage for mandates (in production, use a database)
let mandates = [];

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const mandate = mandates.find(m => m.id === req.params.mandateId);
        if (!mandate) {
            return cb(new Error('Mandate not found'));
        }
        
        const date = moment().format('YYYY-MM-DD');
        const originalName = path.parse(file.originalname).name;
        const extension = path.extname(file.originalname);
        
        const filename = `${mandate.mandateNumber}_${date}_${originalName}${extension}`;
        cb(null, filename);
    }
});

const upload = multer({ 
    storage: storage,
    fileFilter: (req, file, cb) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only JPEG, PNG, and PDF files are allowed.'));
        }
    },
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    }
});

// API Routes
app.get('/api/mandates', (req, res) => {
    res.json(mandates);
});

app.post('/api/mandates', (req, res) => {
    const { mandateNumber, vendorName, description } = req.body;
    
    const mandate = {
        id: uuidv4(),
        mandateNumber,
        vendorName,
        description,
        createdAt: new Date().toISOString(),
        invoices: []
    };
    
    mandates.push(mandate);
    res.json(mandate);
});

// Serve upload page for specific mandate
app.get('/submit/:mandateId', (req, res) => {
    const mandate = mandates.find(m => m.id === req.params.mandateId);
    if (!mandate) {
        return res.status(404).send('Mandate not found');
    }
    
    res.sendFile(path.join(__dirname, 'public', 'upload.html'));
});

// Handle file upload - UPDATED VERSION
app.post('/submit/:mandateId/upload', upload.single('invoice'), async (req, res) => {
    try {
        const mandateId = req.params.mandateId;
        const mandate = mandates.find(m => m.id === mandateId);
        
        if (!mandate) {
            return res.status(404).json({ error: 'Mandate not found' });
        }

        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const filePath = req.file.path;
        console.log(`📁 Processing file: ${req.file.filename}`);

        let extractedText = '';
        let structuredData = {};

        // Step 1: OCR Processing
        try {
            console.log('🔍 Starting OCR...');
            extractedText = await processOCR(filePath);
            console.log('✅ OCR completed, extracted', extractedText.length, 'characters');
        } catch (ocrError) {
            console.error('❌ OCR failed:', ocrError.message);
            return res.status(400).json({ 
                error: 'Could not read the document: ' + ocrError.message,
                suggestion: 'Please try a clearer image or different file format'
            });
        }
        
        // Step 2: LLM Processing
        try {
            console.log('🤖 Processing with LLM...');
            structuredData = await extractStructuredData(extractedText);
            console.log('✅ Data extraction completed');
        } catch (llmError) {
            console.error('❌ LLM processing failed:', llmError.message);
            // Continue with basic extraction - don't fail the whole process
            structuredData = {
                vendor_name: 'Unknown',
                invoice_number: 'Unknown', 
                total_amount: 0,
                extraction_method: 'failed',
                error: llmError.message
            };
        }
        
        // Step 3: Store invoice data
        const invoiceData = {
            id: uuidv4(),
            filename: req.file.filename,
            originalName: req.file.originalname,
            filePath: filePath,
            uploadedAt: new Date().toISOString(),
            extractedText,
            structuredData,
            mandateId: mandateId
        };
        
        mandate.invoices.push(invoiceData);
        
        // Step 4: Push to Google Sheets (optional)
        try {
            console.log('📊 Attempting to push to Google Sheets...');
            const sheetsResult = await pushToGoogleSheets(mandate, invoiceData);
            if (sheetsResult.success) {
                console.log('✅ Google Sheets updated');
            } else {
                console.log('⚠️ Google Sheets skipped:', sheetsResult.reason || sheetsResult.error);
            }
        } catch (sheetsError) {
            console.error('❌ Google Sheets error:', sheetsError.message);
            // Continue without failing - Sheets is optional
        }
        
        res.json({
            success: true,
            message: 'Invoice uploaded and processed successfully',
            invoiceId: invoiceData.id,
            structuredData: structuredData,
            extractedTextLength: extractedText.length,
            processingNotes: {
                ocr: 'success',
                llm: structuredData.extraction_method || 'success',
                sheets: 'attempted'
            }
        });

    } catch (error) {
        console.error('❌ Error processing upload:', error);
        res.status(500).json({ 
            error: 'Processing failed', 
            details: error.message,
            suggestion: 'Please try uploading again or contact support'
        });
    }
});

// Get mandate info for upload page
app.get('/api/mandates/:mandateId', (req, res) => {
    const mandate = mandates.find(m => m.id === req.params.mandateId);
    if (!mandate) {
        return res.status(404).json({ error: 'Mandate not found' });
    }
    res.json(mandate);
});

// Get local IP automatically
function getLocalIP() {
    const os = require('os');
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const interface of interfaces[name]) {
            if (interface.family === 'IPv4' && !interface.internal) {
                return interface.address;
            }
        }
    }
    return 'localhost';
}

const localIP = getLocalIP();

app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Invoice Processor Server Started!`);
    console.log(`\n📱 Access from devices:`);
    console.log(`   Local:   http://localhost:${PORT}`);
    console.log(`   Network: http://${localIP}:${PORT}`);
    console.log(`\n📋 For mandate uploads, use:`);
    console.log(`   http://${localIP}:${PORT}/submit/[MANDATE_ID]`);
    console.log(`\n🔗 Or start ngrok for public access:`);
    console.log(`   ngrok http ${PORT}`);
});