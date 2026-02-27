// ==========================
// RFID Clothing Shop Backend
// ==========================

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const mqtt = require('mqtt');
const path = require('path');

const app = express();
const PORT = 9225;
const http = require('http');
const WebSocket = require('ws');

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
// ==========================
// Middleware
// ==========================
app.use(cors());
app.use(express.json()); // built-in body parser

// ==========================
// Database Setup
// ==========================
const DB_PATH = path.join(__dirname, 'rfid_shop.db');
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error('❌ Database connection error:', err.message);
  else console.log('✅ Connected to SQLite database');
});

// Initialize tables if not exist
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      balance INTEGER DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL,
      type TEXT NOT NULL,
      item_name TEXT,
      quantity INTEGER,
      amount INTEGER NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS latest_card (
      id INTEGER PRIMARY KEY CHECK(id=1),
      uid TEXT,
      balance INTEGER DEFAULT 0
    )
  `);
});

// ==========================
// Helper Function
// ==========================
function sendError(res, message, code = 400) {
  return res.status(code).json({ success: false, error: message });
}

function setLatestCard(uid, balance) {
  db.run(`
    INSERT INTO latest_card(id, uid, balance) VALUES(1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET uid=excluded.uid, balance=excluded.balance
  `, [uid, balance]);
}

// ==========================
// TOP-UP API
// ==========================
app.post('/topup', (req, res) => {
  const { uid, amount } = req.body;

  if (!uid || typeof amount !== 'number' || amount <= 0) {
    return sendError(res, "Invalid top-up data");
  }

  db.serialize(() => {
    db.run(`INSERT OR IGNORE INTO users(uid) VALUES(?)`, [uid]);

    db.run(
      `UPDATE users SET balance = balance + ? WHERE uid = ?`,
      [amount, uid],
      function (err) {
        if (err) return sendError(res, err.message, 500);

        db.run(
          `INSERT INTO transactions(uid,type,amount) VALUES(?,?,?)`,
          [uid, 'topup', amount],
          (err) => {
            if (err) console.error("❌ Transaction insert error:", err);
          }
        );

        db.get(
          `SELECT balance FROM users WHERE uid = ?`,
          [uid],
          (err, row) => {
            if (err) return sendError(res, err.message, 500);

            // Update latest card
            setLatestCard(uid, row.balance);

            // Publish MQTT
            mqttClient.publish(BALANCE_TOPIC, JSON.stringify({ uid, balance: row.balance }));
            mqttClient.publish(TOPUP_TOPIC, JSON.stringify({ uid, balance: row.balance }));

            res.json({ success: true, balance: row.balance });
          }
        );
      }
    );
  });
});

// ==========================
// PURCHASE API
// ==========================
app.post('/purchase', (req, res) => {
  const { uid, items, total } = req.body;

  if (!uid || !Array.isArray(items) || items.length === 0 || typeof total !== 'number') {
    return sendError(res, "Invalid purchase data");
  }

  db.get(`SELECT balance FROM users WHERE uid = ?`, [uid], (err, row) => {
    if (err) return sendError(res, err.message, 500);
    if (!row) return sendError(res, "User not found");
    if (row.balance < total) return sendError(res, "Insufficient funds");

    db.serialize(() => {
      db.run("BEGIN TRANSACTION");

      db.run(
        `UPDATE users SET balance = balance - ? WHERE uid = ?`,
        [total, uid]
      );

      const stmt = db.prepare(`
        INSERT INTO transactions(uid,type,item_name,quantity,amount)
        VALUES(?,?,?,?,?)
      `);

      items.forEach(item => {
        stmt.run(
          uid,
          'purchase',
          item.name,
          item.quantity || 1,
          item.price * (item.quantity || 1)
        );
      });

      stmt.finalize();

      db.run("COMMIT", (err) => {
        if (err) return sendError(res, err.message, 500);

        db.get(`SELECT balance FROM users WHERE uid = ?`, [uid], (err, row) => {
          if (err) return sendError(res, err.message, 500);

          // Update latest card
          setLatestCard(uid, row.balance);

          // Publish MQTT
          mqttClient.publish(BALANCE_TOPIC, JSON.stringify({ uid, balance: row.balance }));

          res.json({ success: true, balance: row.balance });
        });
      });
    });
  });
});

// ==========================
// GET TRANSACTIONS API
// ==========================
app.get('/transactions', (req, res) => {
  db.all(
    `SELECT * FROM transactions
     ORDER BY timestamp DESC
     LIMIT 100`,
    [],
    (err, rows) => {
      if (err) return sendError(res, err.message, 500);

      res.json(rows);
    }
  );
});

// ==========================
// CURRENT CARD API (for frontend)
// ==========================
app.get('/current-card', (req, res) => {
  db.get(`SELECT uid, balance FROM latest_card WHERE id=1`, [], (err, row) => {
    if (err) return sendError(res, err.message, 500);
    if (!row) return res.json({ uid: null, balance: 0 });
    res.json({ uid: row.uid, balance: row.balance });
  });
});

// ==========================
// HEALTH CHECK
// ==========================
app.use(express.static(__dirname));
app.get('/', (req, res) => {
  res.json({ message: "RFID Clothing Shop Backend Running" });
});

// ==========================
// MQTT Integration
// ==========================
const TEAM_ID = "batidao";
const MQTT_BROKER = "mqtt://157.173.101.159:1883";

const STATUS_TOPIC = `rfid/${TEAM_ID}/card/status`;
const TOPUP_TOPIC = `rfid/${TEAM_ID}/card/topup`;
const BALANCE_TOPIC = `rfid/${TEAM_ID}/card/balance`;

const mqttClient = mqtt.connect(MQTT_BROKER);

mqttClient.on('connect', () => {
  console.log("✅ Connected to MQTT broker");
  mqttClient.subscribe([STATUS_TOPIC, TOPUP_TOPIC, BALANCE_TOPIC], (err) => {
    if (err) console.error("❌ MQTT subscribe error:", err);
  });
});

mqttClient.on('message', (topic, message) => {
  try {
    const data = JSON.parse(message.toString());
    const uid = data.uid;
    const balance = data.balance || 0;

    console.log("📡 MQTT message received:", topic, data);

    if (topic === BALANCE_TOPIC || topic === TOPUP_TOPIC) {
      db.run(`INSERT OR IGNORE INTO users(uid) VALUES(?)`, [uid]);
      db.run(`UPDATE users SET balance = ? WHERE uid = ?`, [balance, uid], (err) => {
        if (err) console.error("❌ SQLite update error:", err);
        else console.log(`✅ Balance updated via MQTT for UID ${uid}: ${balance}`);
      });

      db.run(
        `INSERT INTO transactions(uid,type,amount) VALUES(?,?,?)`,
        [uid, 'topup', balance],
        (err) => {
          if (err) console.error("❌ MQTT transaction insert error:", err);
        }
      );

      // Update latest card
      setLatestCard(uid, balance);
    }

    if (topic === STATUS_TOPIC) {
      console.log(`🆔 Card status update received for UID ${uid}`);
      setLatestCard(uid, balance);
    }

  } catch (err) {
    console.error("❌ MQTT message parse error:", err);
  }
});

// ==========================
// START SERVER
// ==========================
server.listen(PORT, () => {
  console.log(`🚀 Backend running at http://localhost:${PORT}`);
});