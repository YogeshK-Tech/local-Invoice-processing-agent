const Tesseract = require('tesseract.js');
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');

async function processOCR(filePath) {
    try {
        const fileExtension = path.extname(filePath).toLowerCase();
        
        // Check file size first
        const stats = fs.statSync(filePath);
        if (stats.size < 1024) { // Less than 1KB
            throw new Error('Image file too small or corrupted');
        }
        
        if (fileExtension === '.pdf') {
            return await processPDF(filePath);
        } else {
            return await processImage(filePath);
        }
    } catch (error) {
        console.error('OCR Error:', error);
        throw new Error(`Failed to extract text from file: ${error.message}`);
    }
}

async function processImage(imagePath) {
    console.log(`Processing image with OCR: ${imagePath}`);
    
    try {
        const { data: { text } } = await Tesseract.recognize(imagePath, 'eng', {
            logger: m => {
                if (m.status === 'recognizing text' && m.progress) {
                    console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
                }
            },
            errorHandler: err => console.error('Tesseract error:', err)
        });
        
        if (!text || text.trim().length < 10) {
            throw new Error('No readable text found in image. Please ensure the image is clear and contains text.');
        }
        
        return text.trim();
        
    } catch (error) {
        console.error('Image OCR failed:', error);
        throw new Error('Could not read text from image. Please try a clearer photo.');
    }
}

async function processPDF(pdfPath) {
    console.log(`Processing PDF: ${pdfPath}`);
    
    try {
        const dataBuffer = fs.readFileSync(pdfPath);
        const data = await pdfParse(dataBuffer);
        
        if (!data.text || data.text.trim().length < 10) {
            throw new Error('No readable text found in PDF');
        }
        
        return data.text.trim();
        
    } catch (error) {
        console.error('PDF processing failed:', error);
        throw new Error('Could not read PDF content');
    }
}

module.exports = {
    processOCR
};