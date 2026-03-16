/**
 * Quick test script for Nano Gateway
 * Run with: npx tsx test-gateway.ts
 */

import WebSocket from 'ws';

const GATEWAY_URL = 'ws://127.0.0.1:18790/gateway';
const TOKEN = 'test123';

interface RpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params?: any;
}

async function testGateway(): Promise<void> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(GATEWAY_URL);
    let requestId = 0;
    let testsPassed = 0;
    let testsFailed = 0;

    ws.on('open', () => {
      console.log('✓ Connected to gateway');
      
      // Authenticate
      ws.send(JSON.stringify({
        type: 'auth',
        token: TOKEN,
      }));
    });

    ws.on('message', (data: Buffer) => {
      const message = JSON.parse(data.toString('utf-8'));
      
      // Handle auth response
      if (message.type === 'auth') {
        if (message.success) {
          console.log('✓ Authentication successful');
          
          // Test ping
          requestId++;
          ws.send(JSON.stringify({
            jsonrpc: '2.0',
            id: requestId,
            method: 'ping',
            params: {},
          }));
        } else {
          console.error('✗ Authentication failed');
          ws.close();
          reject(new Error('Auth failed'));
        }
        return;
      }

      // Handle RPC responses
      if (message.jsonrpc === '2.0') {
        if (message.error) {
          console.error(`✗ RPC ${message.id} failed:`, message.error.message);
          testsFailed++;
        } else {
          console.log(`✓ RPC ${message.id} (${message.result?.method || 'ok'}):`, message.result);
          testsPassed++;
        }

        // After ping, test status
        if (message.id === 1) {
          requestId++;
          ws.send(JSON.stringify({
            jsonrpc: '2.0',
            id: requestId,
            method: 'status',
            params: {},
          }));
          return;
        }

        // After status, test session creation
        if (message.id === 2) {
          requestId++;
          ws.send(JSON.stringify({
            jsonrpc: '2.0',
            id: requestId,
            method: 'session.create',
            params: {
              agentId: 'test-agent',
              metadata: { name: 'Test Agent' },
            },
          }));
          return;
        }

        // After session creation, list sessions
        if (message.id === 3) {
          requestId++;
          ws.send(JSON.stringify({
            jsonrpc: '2.0',
            id: requestId,
            method: 'session.list',
            params: {},
          }));
          return;
        }

        // All tests done
        if (message.id === 4) {
          console.log(`\n=== Test Results ===`);
          console.log(`Passed: ${testsPassed}`);
          console.log(`Failed: ${testsFailed}`);
          ws.close();
          resolve();
        }
      }
    });

    ws.on('error', (error) => {
      console.error('✗ WebSocket error:', error.message);
      reject(error);
    });

    ws.on('close', () => {
      console.log('Connection closed');
    });

    // Timeout after 10 seconds
    setTimeout(() => {
      console.error('Test timeout');
      ws.close();
      reject(new Error('Timeout'));
    }, 10000);
  });
}

// Start gateway in background, then run tests
import { spawn } from 'child_process';

console.log('Starting Nano Gateway for testing...\n');

const gateway = spawn('node', ['dist/cli.js', 'run', '--port', '18790', '--token', TOKEN], {
  stdio: ['ignore', 'pipe', 'pipe'],
});

gateway.stdout.on('data', (data) => {
  const output = data.toString();
  if (output.includes('listening')) {
    console.log('Gateway started, running tests...\n');
    setTimeout(() => {
      testGateway()
        .then(() => {
          console.log('\nCleaning up...');
          gateway.kill();
          process.exit(0);
        })
        .catch((error) => {
          console.error('Test failed:', error);
          gateway.kill();
          process.exit(1);
        });
    }, 500);
  }
});

gateway.stderr.on('data', (data) => {
  console.error('Gateway error:', data.toString());
});
