#!/bin/bash
# Start backend
node server.js &
BACKEND_PID=$!

# Start frontend
cd client
npm run dev &
FRONTEND_PID=$!

# Save PIDs
echo $BACKEND_PID > ../backend.pid
echo $FRONTEND_PID > ../frontend.pid

# Wait for them to be ready
sleep 5
