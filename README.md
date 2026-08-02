# Accounting System

A complete local accounting application with a React frontend, FastAPI backend, SQLite database, and Excel export.

## Features

- Add income and expense transactions
- View all transactions in a table
- See totals and balance summary
- Export transactions to an Excel workbook
- SQLite database created automatically on first run

## Prerequisites

- Python 3.12+ (recommended)
- Node.js 18+

## Backend setup

1. Open a terminal in the project root.
2. Create and activate a virtual environment if you want an isolated setup.
3. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the backend:
   ```bash
   uvicorn backend.main:app --reload --port 8000
   ```

The API will be available at http://127.0.0.1:8000/docs.

## Frontend setup

1. Open a second terminal in the project root.
2. Install frontend dependencies:
   ```bash
   cd frontend
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```

The frontend will be available at http://127.0.0.1:5173.

## Notes

- The SQLite database file will be created automatically in the backend folder as app.db.
- Excel export is generated using openpyxl.
