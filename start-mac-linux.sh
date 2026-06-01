#!/bin/bash
echo "============================================"
echo "  IRP5 PDF Protector - Starting Up"
echo "============================================"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "ERROR: Node.js not found. Install from https://nodejs.org"
    exit 1
fi

echo "Installing dependencies..."
npm install
cd server && npm install && cd ..
cd client && npm install && cd ..

echo ""
echo "Starting backend on port 3001..."
cd server && node index.js &
SERVER_PID=$!
cd ..

sleep 2

echo "Starting frontend on port 3000..."
cd client && npm start &
CLIENT_PID=$!
cd ..

echo ""
echo "App running at http://localhost:3000"
echo "Press Ctrl+C to stop"

trap "kill $SERVER_PID $CLIENT_PID" EXIT
wait
