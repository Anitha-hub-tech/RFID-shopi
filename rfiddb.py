import sqlite3
import os

# File path for your database
db_file = 'rfid_shop.db'

# Remove existing DB if present to start fresh (optional)
if os.path.exists(db_file):
    os.remove(db_file)

# Connect to SQLite (will create file if missing)
conn = sqlite3.connect(db_file)
cursor = conn.cursor()

# Create users table (empty)
cursor.execute("""
CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    balance INTEGER DEFAULT 0
)
""")

# Create transactions table (empty)
cursor.execute("""
CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT NOT NULL,
    type TEXT NOT NULL,
    item_name TEXT,
    quantity INTEGER,
    amount INTEGER NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
)
""")

conn.commit()
conn.close()

print("✅ rfid_shop.db created successfully. Ready for your Node.js backend!")