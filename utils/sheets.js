const path = require('path');
const fs = require('fs');

// Path to your Google Service Account credentials
const CREDENTIALS_PATH = path.join(__dirname, '..', 'config', 'google-credentials.json');

// ⚠️ Make sure SPREADSHEET_ID is set in your .env file
const SPREADSHEET_ID = process.env.SPREADSHEET_ID;

async function pushToGoogleSheets(mandate, invoiceData) {
    // Check if Google Sheets is configured
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        console.log('❌ Google Sheets not configured - credentials file missing');
        return { success: false, reason: 'credentials_missing' };
    }

    if (SPREADSHEET_ID === 'YOUR_SPREADSHEET_ID_HERE') {
        console.log('❌ Google Sheets not configured - please update SPREADSHEET_ID');
        return { success: false, reason: 'spreadsheet_id_missing' };
    }

    try {
        const { google } = require('googleapis');
        
        // Read and validate credentials
        const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
        if (!credentials.private_key || !credentials.client_email) {
            throw new Error('Invalid credentials file');
        }

        console.log('📊 Connecting to Google Sheets...');

        // Initialize Google Sheets API
        const auth = new google.auth.GoogleAuth({
            keyFile: CREDENTIALS_PATH,
            scopes: ['https://www.googleapis.com/auth/spreadsheets']
        });

        const authClient = await auth.getClient();
        const sheets = google.sheets({ version: 'v4', auth: authClient });

        // Ensure headers exist first
        await ensureHeaders(sheets);

        // Prepare row data
        const rowData = [
            mandate.mandateNumber || 'Unknown',
            mandate.vendorName || 'Unknown',
            invoiceData.structuredData.vendor_name || 'Unknown',
            invoiceData.structuredData.invoice_number || 'Unknown',
            invoiceData.structuredData.invoice_date || '',
            invoiceData.structuredData.due_date || '',
            invoiceData.structuredData.total_amount || 0,
            invoiceData.structuredData.currency || 'USD',
            invoiceData.structuredData.tax_amount || '',
            invoiceData.filename || 'Unknown',
            new Date(invoiceData.uploadedAt).toLocaleString(),
            invoiceData.structuredData.extraction_method || 'unknown',
            'Processed'
        ];

        console.log('📝 Adding row to Google Sheets:', rowData);

        // Append the data
        const response = await sheets.spreadsheets.values.append({
            spreadsheetId: SPREADSHEET_ID,
            range: 'Sheet1!A:M', // Updated to include extraction method column
            valueInputOption: 'RAW',
            resource: {
                values: [rowData]
            }
        });

        console.log('✅ Data pushed to Google Sheets successfully!');
        console.log(`📊 Added to row ${response.data.updates.updatedRange}`);
        
        return { success: true, response: response.data };

    } catch (error) {
        console.error('❌ Error pushing to Google Sheets:', error.message);
        
        // More specific error messages
        if (error.message.includes('not found')) {
            console.error('🔍 Spreadsheet not found - check your SPREADSHEET_ID and sharing permissions');
        } else if (error.message.includes('permission')) {
            console.error('🔐 Permission denied - make sure the service account has edit access to the sheet');
        }
        
        return { success: false, error: error.message };
    }
}

async function ensureHeaders(sheets) {
    try {
        // Check if headers exist
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: 'Sheet1!A1:M1'
        });

        if (!response.data.values || response.data.values.length === 0) {
            // Add headers
            const headers = [
                'Mandate Number',      // A
                'Mandate Vendor',      // B
                'Invoice Vendor',      // C
                'Invoice Number',      // D
                'Invoice Date',        // E
                'Due Date',           // F
                'Total Amount',       // G
                'Currency',           // H
                'Tax Amount',         // I
                'Filename',           // J
                'Upload Date',        // K
                'Extraction Method',  // L
                'Status'              // M
            ];

            await sheets.spreadsheets.values.update({
                spreadsheetId: SPREADSHEET_ID,
                range: 'Sheet1!A1:M1',
                valueInputOption: 'RAW',
                resource: { values: [headers] }
            });

            // Format the header row
            await sheets.spreadsheets.batchUpdate({
                spreadsheetId: SPREADSHEET_ID,
                resource: {
                    requests: [{
                        repeatCell: {
                            range: {
                                sheetId: 0,
                                startRowIndex: 0,
                                endRowIndex: 1,
                                startColumnIndex: 0,
                                endColumnIndex: 13
                            },
                            cell: {
                                userEnteredFormat: {
                                    backgroundColor: { red: 0.9, green: 0.9, blue: 0.9 },
                                    textFormat: { bold: true }
                                }
                            },
                            fields: 'userEnteredFormat(backgroundColor,textFormat)'
                        }
                    }]
                }
            });

            console.log('📋 Headers added and formatted in Google Sheets');
        } else {
            console.log('📋 Headers already exist in Google Sheets');
        }
    } catch (error) {
        console.error('⚠️ Error ensuring headers:', error.message);
    }
}

module.exports = {
    pushToGoogleSheets
};