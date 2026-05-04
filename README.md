# Local Invoice Processing Agent

An intelligent, local-first system for processing invoices using OCR, LLMs, and Google Sheets integration.

## 🚀 Features

- **Local OCR**: Extracts text from images and PDFs using Tesseract.
- **Local AI Extraction**: Uses **Ollama** (llama3.2, mistral, etc.) to extract structured data (vendor, amount, date) without sending data to external APIs.
- **Google Sheets Integration**: Automatically logs processed invoices to a centralized spreadsheet.
- **Mobile-Friendly**: Web-based upload interface accessible via local network.

## 🛠️ Prerequisites

- **Node.js** (v16+)
- **Tesseract OCR** installed on your system.
- **Ollama** installed and running locally.
- **Google Cloud Project** with Sheets API enabled (for spreadsheet logging).

## 📦 Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/YogeshK-Tech/local-Invoice-processing-agent.git
   cd local-Invoice-processing-agent
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment**:
   - Copy `.env.example` to `.env`:
     ```bash
     cp .env.example .env
     ```
   - Update `SPREADSHEET_ID` in `.env`.

4. **Add Google Credentials**:
   - Place your service account JSON file at `config/google-credentials.json`.

## 🚦 Usage

1. **Start the server**:
   ```bash
   node server.js
   ```

2. **Access the application**:
   - Local: `http://localhost:5000`
   - Network: `http://[YOUR_IP]:5000`

3. **Process an Invoice**:
   - Create a mandate via the API or UI.
   - Upload an invoice (JPG, PNG, or PDF).
   - Watch the extraction happen locally!

## 🔒 Security

- **Local-First**: All OCR and LLM processing happens on your machine.
- **Ignored Files**: `node_modules`, `uploads`, and `google-credentials.json` are excluded from Git to prevent data leaks.

## 📄 License

MIT
