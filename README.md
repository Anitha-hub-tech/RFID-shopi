# RFID-shopi
and ecomerce platform on RFID card dommunication
IoT Web Dashboard – Team Batidao
.Live Application URL

The live Web Dashboard application is available at:

http://157.173.101.159:9025
.Replace this with your real live deployed URL if different.

. Project Overview

This project is a complete IoT Web Dashboard system that connects:

ESP8266 (MicroPython)

MQTT Broker

Node.js Backend Server

Web Dashboard (Frontend)

The system allows real-time communication between an IoT device and a web application.

. System Architecture

The system consists of four main components:

. ESP8266 (MicroPython)

The ESP8266:

Connects to WiFi

Connects to MQTT Broker

Publishes balance updates

Subscribes to control commands

Identified using:

TEAM_ID = "batidao"
. MQTT Broker

Broker Address:

157.173.101.159
Port: 1883

The MQTT broker enables real-time communication between:

ESP8266 device

Node.js backend

Protocol used:

MQTT
. Backend Server (Node.js)

Backend Responsibilities:

Connect to MQTT broker

Receive device messages

Broadcast updates to frontend

Serve static files (HTML, CSS, JS)

Serve images directory

Provide REST API endpoints

Provide WebSocket real-time updates

Server runs on:

Port: 9025

Backend Technology Stack:

Node.js

Express.js

MQTT.js

WebSocket

. Web Dashboard (Frontend)

The Web Dashboard:

Displays live balance updates

Communicates using WebSocket

Sends commands to backend

Displays images from /images directory

Access via:

http://157.173.101.159:9025
. Project Structure
project-root/
│
├── server.js
├── package.json
├── public/
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   └── images/
│       ├── logo.png
│       └── other-images.png
└── esp8266/
    └── main.py
. Communication Flow
Step 1 – Device to MQTT

ESP8266 publishes:

batidao/balance
Step 2 – MQTT to Backend

Node.js subscribes to:

batidao/#
Step 3 – Backend to Browser

Backend pushes updates via:

WebSocket
Step 4 – Browser Displays Update

Dashboard updates in real-time without page refresh.
. How to Run the Project
. Install Dependencies
npm install
. Start Server
node server.js

You should see:

Server running on port 9025
Connected to MQTT Broker
. Access Dashboard

Open browser:

http://157.173.101.159:9025
. Configuration Summary

Make sure these values match everywhere:

TEAM_ID
batidao
MQTT Broker
157.173.101.159
Port: 1883
Backend Port
9025
. Protocols Used

MQTT (device communication)

HTTP (web serving)

WebSocket (real-time updates)

. Features

 Real-time balance update
 WebSocket live communication
 MQTT device integration
 Static file serving
 Image directory support
 REST API endpoints
 Scalable backend design

 Important Notes

TEAM_ID must match in ESP and backend.

MQTT broker IP must be correct.

Backend port must be open.

Images must be placed inside public/images/.

.Team

Team Name:

Batidao
