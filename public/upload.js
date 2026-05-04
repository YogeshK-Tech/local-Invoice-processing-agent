let mandateId = null;
let selectedFile = null;
let uploadInProgress = false;

document.addEventListener('DOMContentLoaded', async () => {
    // Extract mandate ID from URL
    const pathParts = window.location.pathname.split('/');
    mandateId = pathParts[pathParts.length - 1];
    
    await loadMandateInfo();
    setupEventListeners();
    
    // Test camera permissions on load
    checkCameraSupport();
});

async function loadMandateInfo() {
    try {
        const response = await fetch(`/api/mandates/${mandateId}`);
        if (!response.ok) throw new Error('Mandate not found');
        
        const mandate = await response.json();
        
        document.getElementById('mandateInfo').innerHTML = `
            <div class="mandate-card">
                <h3>📋 ${mandate.mandateNumber}</h3>
                <p><strong>Vendor:</strong> ${mandate.vendorName}</p>
                <p><strong>Description:</strong> ${mandate.description}</p>
            </div>
        `;
    } catch (error) {
        console.error('Error loading mandate info:', error);
        document.getElementById('mandateInfo').innerHTML = `
            <div class="error">❌ Error loading mandate information</div>
        `;
    }
}

function setupEventListeners() {
    // Camera button
    document.getElementById('cameraBtn').addEventListener('click', () => {
        if (uploadInProgress) return;
        document.getElementById('cameraInput').click();
    });
    
    // Gallery button
    document.getElementById('galleryBtn').addEventListener('click', () => {
        if (uploadInProgress) return;
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.addEventListener('change', handleFileSelect);
        input.click();
    });
    
    // File button
    document.getElementById('fileBtn').addEventListener('click', () => {
        if (uploadInProgress) return;
        document.getElementById('fileInput').click();
    });
    
    // File input handlers
    document.getElementById('cameraInput').addEventListener('change', handleFileSelect);
    document.getElementById('fileInput').addEventListener('change', handleFileSelect);
    
    // Upload button
    document.getElementById('uploadBtn').addEventListener('click', handleUpload);
}

async function checkCameraSupport() {
    try {
        // Check if camera is supported
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            console.log('Camera not supported');
            return;
        }
        
        // Test camera access (don't actually use it, just check permission)
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: 'environment' } 
        });
        stream.getTracks().forEach(track => track.stop());
        console.log('Camera access granted');
        
    } catch (error) {
        console.log('Camera access denied or not available:', error);
        // Hide camera button if no access
        document.getElementById('cameraBtn').style.display = 'none';
    }
}

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    // File size check (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
        alert('File too large. Please choose a file smaller than 10MB.');
        return;
    }
    
    selectedFile = file;
    showPreview(file);
}

function showPreview(file) {
    const preview = document.getElementById('preview');
    const uploadBtn = document.getElementById('uploadBtn');
    
    preview.style.display = 'block';
    uploadBtn.style.display = 'block';
    uploadBtn.disabled = false;
    
    if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => {
            preview.innerHTML = `
                <div class="image-preview">
                    <img src="${e.target.result}" alt="Preview">
                    <div class="file-info">
                        <p>📸 ${file.name}</p>
                        <p>📏 ${(file.size / 1024 / 1024).toFixed(2)} MB</p>
                        <button onclick="clearSelection()" class="clear-btn">❌ Clear</button>
                    </div>
                </div>
            `;
        };
        reader.readAsDataURL(file);
    } else {
        preview.innerHTML = `
            <div class="file-preview">
                <div class="file-icon">📄</div>
                <div class="file-info">
                    <p>📎 ${file.name}</p>
                    <p>📏 ${(file.size / 1024 / 1024).toFixed(2)} MB</p>
                    <p>📋 ${file.type || 'Document'}</p>
                    <button onclick="clearSelection()" class="clear-btn">❌ Clear</button>
                </div>
            </div>
        `;
    }
}

function clearSelection() {
    selectedFile = null;
    document.getElementById('preview').style.display = 'none';
    document.getElementById('uploadBtn').style.display = 'none';
    document.getElementById('cameraInput').value = '';
    document.getElementById('fileInput').value = '';
}

async function handleUpload() {
    if (!selectedFile || uploadInProgress) {
        return;
    }
    
    uploadInProgress = true;
    
    const formData = new FormData();
    formData.append('invoice', selectedFile);
    
    // Show progress
    document.getElementById('progress').style.display = 'block';
    document.getElementById('uploadBtn').style.display = 'none';
    
    try {
        updateProgress('📤 Uploading file...', 10);
        
        const response = await fetch(`/submit/${mandateId}/upload`, {
            method: 'POST',
            body: formData
        });
        
        updateProgress('🔍 Reading document...', 30);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Upload failed');
        }
        
        updateProgress('🤖 Extracting data...', 60);
        
        const result = await response.json();
        
        updateProgress('📊 Saving to spreadsheet...', 80);
        
        // Simulate final processing
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        updateProgress('✅ Complete!', 100);
        
        setTimeout(() => showResult(result), 500);
        
    } catch (error) {
        console.error('Upload error:', error);
        showError(error.message || 'Upload failed. Please try again.');
    } finally {
        uploadInProgress = false;
    }
}

function updateProgress(text, percentage) {
    document.getElementById('progressText').textContent = text;
    document.querySelector('.progress-fill').style.width = percentage + '%';
}

function showResult(result) {
    document.getElementById('progress').style.display = 'none';
    const resultDiv = document.getElementById('result');
    
    if (result.success) {
        resultDiv.innerHTML = `
            <div class="success">
                <h3>✅ Invoice Processed Successfully!</h3>
                <div class="extracted-data">
                    <h4>📋 Extracted Information:</h4>
                    <div class="data-grid">
                        ${formatExtractedData(result.structuredData)}
                    </div>
                </div>
                <p>📊 Data has been automatically added to the Google Sheet.</p>
                <button onclick="uploadAnother()" class="action-btn">📤 Upload Another Invoice</button>
            </div>
        `;
    } else {
        resultDiv.innerHTML = `
            <div class="error">
                <h3>❌ Processing Failed</h3>
                <p>${result.error || 'Unknown error occurred'}</p>
                <button onclick="uploadAnother()" class="action-btn">🔄 Try Again</button>
            </div>
        `;
    }
    
    resultDiv.style.display = 'block';
}

function formatExtractedData(data) {
    if (!data) return '<p>No data extracted</p>';
    
    const fields = [
        { key: 'vendor_name', label: '🏢 Vendor', value: data.vendor_name },
        { key: 'invoice_number', label: '📄 Invoice #', value: data.invoice_number },
        { key: 'invoice_date', label: '📅 Date', value: data.invoice_date },
        { key: 'total_amount', label: '💰 Amount', value: data.total_amount ? `${data.currency || '$'} ${data.total_amount}` : null },
        { key: 'due_date', label: '⏰ Due Date', value: data.due_date }
    ];
    
    return fields
        .filter(field => field.value && field.value !== 'Unknown')
        .map(field => `<div class="data-item"><strong>${field.label}:</strong> ${field.value}</div>`)
        .join('');
}

function showError(message) {
    document.getElementById('progress').style.display = 'none';
    const resultDiv = document.getElementById('result');
    
    resultDiv.innerHTML = `
        <div class="error">
            <h3>❌ Error</h3>
            <p>${message}</p>
            <button onclick="uploadAnother()" class="action-btn">🔄 Try Again</button>
        </div>
    `;
    
    resultDiv.style.display = 'block';
}

function uploadAnother() {
    // Reset everything
    clearSelection();
    document.getElementById('result').style.display = 'none';
    document.getElementById('progress').style.display = 'none';
    uploadInProgress = false;
} 