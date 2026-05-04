const axios = require('axios');
const QRCode = require('qrcode');

let mandates = [];

document.addEventListener('DOMContentLoaded', () => {
    loadMandates();
    
    document.getElementById('mandateForm').addEventListener('submit', createMandate);
});

async function createMandate(e) {
    e.preventDefault();
    
    const mandateData = {
        mandateNumber: document.getElementById('mandateNumber').value,
        vendorName: document.getElementById('vendorName').value,
        description: document.getElementById('description').value
    };

    try {
        const response = await axios.post('http://localhost:5000/api/mandates', mandateData);
        const mandate = response.data;
        
        mandates.push(mandate);
        renderMandates();
        
        // Clear form
        document.getElementById('mandateForm').reset();
        
    } catch (error) {
        console.error('Error creating mandate:', error);
        alert('Error creating mandate');
    }
}

async function loadMandates() {
    try {
        const response = await axios.get('http://localhost:5000/api/mandates');
        mandates = response.data;
        renderMandates();
    } catch (error) {
        console.error('Error loading mandates:', error);
    }
}

async function renderMandates() {
    const container = document.getElementById('mandatesContainer');
    container.innerHTML = '';

    for (const mandate of mandates) {
        const mandateDiv = document.createElement('div');
        mandateDiv.className = 'mandate-item';
        
        const submitUrl = `http://172.20.10.7:5000/submit/${mandate.id}`;
        
        // Generate QR code
        const qrCodeDataUrl = await QRCode.toDataURL(submitUrl);
        
        mandateDiv.innerHTML = `
            <h3>Mandate: ${mandate.mandateNumber}</h3>
            <p><strong>Vendor:</strong> ${mandate.vendorName}</p>
            <p><strong>Description:</strong> ${mandate.description}</p>
            <p><strong>Created:</strong> ${new Date(mandate.createdAt).toLocaleString()}</p>
            
            <div class="link-info">
                <p><strong>Submit Link:</strong></p>
                <p><a href="${submitUrl}" target="_blank">${submitUrl}</a></p>
            </div>
            
            <div class="qr-code">
                <p><strong>QR Code for Mobile Access:</strong></p>
                <img src="${qrCodeDataUrl}" alt="QR Code" style="max-width: 200px;">
            </div>
        `;
        
        container.appendChild(mandateDiv);
    }
}