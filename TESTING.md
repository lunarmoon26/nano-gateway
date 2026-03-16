# Testing Nano Gateway

## Quick Start

### 1. Install Dependencies

```bash
npm install
npm run build
```

### 2. Start the Gateway

```bash
# Basic (loopback, no auth)
npm start

# With custom port and token
npm start -- run --port 18790 --token my-secret
```

### 3. Test with a WebSocket Client

#### Option A: Using websocat (recommended)

Install websocat:
```bash
# macOS
brew install websocat

# Or via cargo
cargo install websocat
```

Connect and test:
```bash
# Connect (replace TOKEN if configured)
websocat ws://127.0.0.1:18789/gateway

# Send auth (if token is configured)
{"type": "auth", "token": "my-secret"}

# Send ping
{"jsonrpc": "2.0", "id": 1, "method": "ping", "params": {}}

# Send status request
{"jsonrpc": "2.0", "id": 2, "method": "status", "params": {}}

# Create session
{"jsonrpc": "2.0", "id": 3, "method": "session.create", "params": {"agentId": "test-agent"}}

# List sessions
{"jsonrpc": "2.0", "id": 4, "method": "session.list", "params": {}}
```

#### Option B: Using wscat

Install wscat:
```bash
npm install -g wscat
```

Connect:
```bash
wscat -c ws://127.0.0.1:18789/gateway
```

#### Option C: Using the example client

```bash
cd examples
npm install
npx tsx basic-client.ts
```

#### Option D: Using curl (health endpoint only)

```bash
curl http://127.0.0.1:18789/health
```

Expected response:
```json
{"status":"ok","clients":0}
```

## Expected Responses

### Welcome Message (on connect)
```json
{
  "type": "welcome",
  "clientId": "client-1",
  "protocolVersion": "1.0.0"
}
```

### Authentication Success
```json
{
  "type": "auth",
  "success": true
}
```

### Ping Response
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": "pong"
}
```

### Status Response
```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "status": "ok",
    "timestamp": 1234567890,
    "version": "0.1.0",
    "clientCount": 1
  }
}
```

### Session Create Response
```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": {
    "id": "session-1234567890-abc123",
    "agentId": "test-agent",
    "createdAt": 1234567890,
    "lastActivity": 1234567890,
    "metadata": {
      "name": "Test Agent"
    }
  }
}
```

## Troubleshooting

### Port Already in Use

If you see `EADDRINUSE`, the default port 18789 is already taken. Use a different port:

```bash
npm start -- run --port 18790
```

### Authentication Failed

Make sure you're sending the correct token:

```json
{"type": "auth", "token": "your-configured-token"}
```

### Connection Refused

1. Check if the gateway is running
2. Verify the port number
3. Check firewall settings

## Integration with Pi Agent

The gateway is designed to work with Pi Agent (from `@mariozechner/pi-agent-core`). To integrate:

1. Register custom RPC methods for Pi Agent operations
2. Implement message routing between WebSocket clients and Pi Agent
3. Handle session management for agent conversations

Example custom method:

```typescript
gateway.registerMethod({
  name: 'agent.chat',
  description: 'Send a message to the agent',
  handler: async (params: { sessionId: string; message: string }) => {
    // Forward to Pi Agent
    const response = await piAgent.chat(params.sessionId, params.message);
    return { response };
  },
});
```
