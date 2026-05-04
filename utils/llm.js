const axios = require('axios');

// Configure Ollama endpoint
const OLLAMA_URL = 'http://localhost:11434';

async function extractStructuredData(extractedText) {
    // First check if Ollama is running and get available models
    let availableModel = null;
    
    try {
        console.log('Checking Ollama status...');
        const tagsResponse = await axios.get(`${OLLAMA_URL}/api/tags`, { timeout: 5000 });
        const models = tagsResponse.data.models || [];
        
        if (models.length === 0) {
            console.log('No models found in Ollama');
            return extractBasicInfo(extractedText);
        }
        
        // Prefer smaller, faster models first
        const preferredModels = [
            'llama3.2:1b',    // Fastest
            'qwen2:1.5b',     // Also very fast
            'phi3:mini',      // Microsoft's small model
            'llama3.2:3b',    // Medium
            'mistral:7b',     // Larger but still reasonable
            'llama3.2',       // Default
            'llama2'          // Largest/slowest
        ];
        
        // Find the best available model
        for (const preferred of preferredModels) {
            const modelName = preferred.split(':')[0];
            const foundModel = models.find(m => m.name.toLowerCase().includes(modelName));
            if (foundModel) {
                availableModel = foundModel.name;
                break;
            }
        }
        
        if (!availableModel) {
            availableModel = models[0].name;
        }
        
        console.log(`Found ${models.length} models, using: ${availableModel}`);
        
    } catch (error) {
        console.log('Ollama not available:', error.message);
        return extractBasicInfo(extractedText);
    }

    // Create a shorter, more focused prompt
    const shortText = extractedText.substring(0, 500);
    const prompt = `Extract invoice info from this text. Reply with ONLY valid JSON, no markdown, no explanation:

${shortText}

JSON format:
{"vendor_name":"company","invoice_number":"number","total_amount":0,"currency":"USD","invoice_date":"date"}`;

    try {
        console.log(`🚀 Sending request to Ollama using model: ${availableModel}...`);
        
        const response = await axios.post(`${OLLAMA_URL}/api/generate`, {
            model: availableModel,
            prompt: prompt,
            stream: false,
            options: {
                temperature: 0,
                num_predict: 100,
                stop: ["}"],
                num_ctx: 1024
            }
        }, {
            timeout: 45000,
            headers: {
                'Content-Type': 'application/json'
            }
        });

        const jsonResponse = response.data.response;
        console.log('Raw LLM Response:', jsonResponse.substring(0, 200) + '...');
        
        try {
            // Enhanced JSON cleaning to handle markdown code blocks
            let cleanJson = jsonResponse.trim();
            
            // Remove any text before JSON
            const lines = cleanJson.split('\n');
            let jsonLines = [];
            let insideJson = false;
            let foundStart = false;
            
            for (const line of lines) {
                // Skip lines until we find JSON start
                if (line.includes('{') && !foundStart) {
                    foundStart = true;
                    insideJson = true;
                }
                
                // Skip markdown code blocks
                if (line.trim() === '```' || line.trim().startsWith('```')) {
                    continue;
                }
                
                if (foundStart) {
                    jsonLines.push(line);
                    
                    // Stop at closing brace
                    if (line.includes('}')) {
                        break;
                    }
                }
            }
            
            cleanJson = jsonLines.join('\n');
            
            // Alternative approach: regex to extract JSON
            if (!cleanJson || !cleanJson.includes('{')) {
                const jsonMatch = jsonResponse.match(/\{[^}]*\}/s);
                if (jsonMatch) {
                    cleanJson = jsonMatch[0];
                }
            }
            
            // Final cleanup
            cleanJson = cleanJson.trim();
            
            // Make sure it ends with }
            if (!cleanJson.endsWith('}')) {
                cleanJson += '}';
            }
            
            console.log('Cleaned JSON:', cleanJson);
            
            const structuredData = JSON.parse(cleanJson);
            structuredData.extraction_method = 'llm_success';
            
            console.log('✅ LLM extraction successful:', structuredData);
            return structuredData;
            
        } catch (parseError) {
            console.error('❌ JSON parsing failed:', parseError.message);
            
            // Try one more aggressive approach - extract just the JSON object
            try {
                const jsonMatch = jsonResponse.match(/\{[\s\S]*?\}/);
                if (jsonMatch) {
                    const structuredData = JSON.parse(jsonMatch[0]);
                    structuredData.extraction_method = 'llm_success_regex';
                    console.log('✅ Backup parsing successful:', structuredData);
                    return structuredData;
                }
            } catch (backupError) {
                console.log('Backup parsing also failed');
            }
            
            console.log('Raw response was:', jsonResponse);
            return extractBasicInfo(extractedText);
        }
        
    } catch (error) {
        if (error.code === 'ECONNABORTED') {
            console.error('⏱️ LLM request timed out - model too slow');
        } else {
            console.error('❌ LLM API error:', error.response?.status, error.response?.data || error.message);
        }
        console.log('Using fallback extraction method...');
        return extractBasicInfo(extractedText);
    }
}

function extractBasicInfo(text) {
    console.log('📝 Using regex-based extraction...');
    
    // Improved regex patterns
    const result = {
        vendor_name: 'Unknown',
        invoice_number: 'Unknown',
        invoice_date: null,
        due_date: null,
        total_amount: 0,
        currency: 'USD',
        tax_amount: null,
        items: [],
        vendor_address: null,
        payment_terms: null,
        extraction_method: 'regex_fallback'
    };

    // Clean the text - remove extra whitespace and normalize
    const cleanText = text.replace(/\s+/g, ' ').trim();
    
    // Extract vendor name - look for company patterns
    const vendorPatterns = [
        /(?:from|bill from|vendor|company)[\s:]+([A-Za-z][A-Za-z\s&.,'-]{2,40})(?:\n|bill|invoice)/i,
        /^([A-Z][A-Za-z\s&.,'-]{5,40})(?:\n|\s+\d|\s+[A-Z]{2})/m,
        /([A-Z][a-z]+(?:\s+[A-Z][a-z]*)*(?:\s+(?:Inc|LLC|Corp|Ltd|Co|Company))?)\s*\n/
    ];
    
    for (const pattern of vendorPatterns) {
        const match = cleanText.match(pattern);
        if (match && match[1] && !match[1].includes('INVOICE')) {
            result.vendor_name = match[1].trim();
            break;
        }
    }
    
    // Extract invoice number - be more specific
    const invoicePatterns = [
        /invoice\s*(?:no|number|#)[\s:]*([A-Za-z0-9-_]+)/i,
        /(?:inv|bill)\s*(?:no|#)[\s:]*([A-Za-z0-9-_]+)/i,
        /\b(\d{4,})\b/g // 4+ digit numbers
    ];
    
    for (const pattern of invoicePatterns) {
        const match = cleanText.match(pattern);
        if (match && match[1]) {
            result.invoice_number = match[1].trim();
            break;
        }
    }
    
    // Extract amounts - find reasonable invoice amounts
    const amountPatterns = [
        /(?:total|amount|due|balance)[\s:$]*([0-9,]+(?:\.[0-9]{2})?)/i,
        /\$\s*([0-9,]+(?:\.[0-9]{2})?)/g,
        /\b([0-9,]+\.[0-9]{2})\b/g
    ];
    
    let bestAmount = 0;
    for (const pattern of amountPatterns) {
        const matches = [...cleanText.matchAll(pattern)];
        for (const match of matches) {
            const amount = parseFloat(match[1].replace(/,/g, ''));
            // Look for reasonable invoice amounts (not phone numbers, dates, etc.)
            if (amount >= 1 && amount <= 100000 && amount > bestAmount) {
                bestAmount = amount;
            }
        }
    }
    
    if (bestAmount > 0) {
        result.total_amount = bestAmount;
    }
    
    // Extract date
    const datePatterns = [
        /(\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/g,
        /(\d{1,2}\.\d{1,2}\.\d{4})/g
    ];
    
    for (const pattern of datePatterns) {
        const match = cleanText.match(pattern);
        if (match && match[1]) {
            result.invoice_date = match[1];
            break;
        }
    }

    console.log('✅ Regex extraction completed:', result);
    return result;
}

module.exports = {
    extractStructuredData
};