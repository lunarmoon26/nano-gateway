#!/bin/bash

# Manual test script for Nano Gateway
# This script starts the gateway and demonstrates basic functionality

set -e

PORT=18790
TOKEN="test123"

echo "=== Nano Gateway Manual Test ==="
echo ""

# Start gateway in background
echo "1. Starting gateway on port $PORT..."
node dist/cli.js run --port $PORT --token $TOKEN &
GATEWAY_PID=$!

# Wait for gateway to start
sleep 2

# Check if gateway is running
if ! ps -p $GATEWAY_PID > /dev/null; then
    echo "ERROR: Gateway failed to start"
    exit 1
fi

echo "✓ Gateway started (PID: $GATEWAY_PID)"
echo ""

# Test with a simple WebSocket client (using websocat if available, or node)
echo "2. Testing gateway..."

# Create a simple test client
cat > /tmp/gateway-test.mjs << 'EOF'
import WebSocket from 'ws';

const ws = new WebSocket('ws://127.0.0.1:18790/gateway');

ws.on('open', () => {
    console.log('✓ Connected');
    
    // Authenticate
    ws.send(JSON.stringify({ type: 'auth', token: 'test123' }));
});

ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    
    if (msg.type === 'auth' && msg.success) {
        console.log('✓ Authenticated');
        
        // Ping
        ws.send(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'ping',
            params: {}
        }));
    } else if (msg.jsonrpc === '2.0') {
        console.log('✓ RPC Response:', JSON.stringify(msg.result, null, 2));
        
        if (msg.id === 1) {
            // Status
            ws.send(JSON.stringify({
                jsonrpc: '2.0',
                id: 2,
                method: 'status',
                params: {}
            }));
        } else {
            ws.close();
            process.exit(0);
        }
    } else if (msg.type === 'auth' && !msg.success) {
        console.error('✗ Auth failed');
        ws.close();
        process.exit(1);
    }
});

ws.on('error', (err) => {
    console.error('✗ Error:', err.message);
    process.exit(1);
});

// Timeout
setTimeout(() => {
    console.error('✗ Timeout');
    ws.close();
    process.exit(1);
}, 5000);
EOF

cd /tmp && node gateway-test.mjs

# Cleanup
echo ""
echo "3. Stopping gateway..."
kill $GATEWAY_PID 2>/dev/null || true
wait $GATEWAY_PID 2>/dev/null || true

echo "✓ Test complete!"
