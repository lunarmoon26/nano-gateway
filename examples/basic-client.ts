/**
 * Example: Basic WebSocket Client for Nano Gateway
 * 
 * Demonstrates how to connect, authenticate, and make RPC calls.
 */

import WebSocket from 'ws';

interface RpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params?: any;
}

interface RpcResponse {
  jsonrpc: '2.0';
  id: number;
  result?: any;
  error?: {
    code: number;
    message: string;
  };
}

class NanoGatewayClient {
  private ws: WebSocket;
  private requestId: number = 0;
  private pendingRequests: Map<number, {
    resolve: (result: any) => void;
    reject: (error: Error) => void;
  }> = new Map();

  constructor(url: string = 'ws://127.0.0.1:18789/gateway') {
    this.ws = new WebSocket(url);
    
    this.ws.on('open', () => {
      console.log('Connected to gateway');
    });

    this.ws.on('message', (data: Buffer) => {
      this.handleMessage(data);
    });

    this.ws.on('close', () => {
      console.log('Disconnected from gateway');
    });

    this.ws.on('error', (error) => {
      console.error('WebSocket error:', error.message);
    });
  }

  private handleMessage(data: Buffer): void {
    const message = JSON.parse(data.toString('utf-8'));
    
    // Handle welcome message
    if (message.type === 'welcome') {
      console.log('Welcome! Client ID:', message.clientId);
      return;
    }

    // Handle auth response
    if (message.type === 'auth') {
      console.log('Authentication:', message.success ? 'success' : 'failed');
      return;
    }

    // Handle RPC response
    if (message.jsonrpc === '2.0') {
      const pending = this.pendingRequests.get(message.id);
      if (pending) {
        this.pendingRequests.delete(message.id);
        if (message.error) {
          pending.reject(new Error(message.error.message));
        } else {
          pending.resolve(message.result);
        }
      }
    }
  }

  async authenticate(token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws.send(JSON.stringify({
        type: 'auth',
        token,
      }));
      
      // Simple timeout for auth response
      setTimeout(() => resolve(), 1000);
    });
  }

  async call(method: string, params?: any): Promise<any> {
    const id = ++this.requestId;
    
    return new Promise((resolve, reject) => {
      const request: RpcRequest = {
        jsonrpc: '2.0',
        id,
        method,
        params,
      };

      this.pendingRequests.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(request));

      // Timeout after 30 seconds
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error(`Request timeout: ${method}`));
        }
      }, 30000);
    });
  }

  async ping(): Promise<string> {
    return this.call('ping');
  }

  async status(): Promise<any> {
    return this.call('status');
  }

  async createSession(agentId: string, metadata?: any): Promise<any> {
    return this.call('session.create', { agentId, metadata });
  }

  async listSessions(): Promise<any[]> {
    return this.call('session.list');
  }

  close(): void {
    this.ws.close();
  }
}

// Example usage
async function main() {
  const client = new NanoGatewayClient();

  try {
    // Wait for connection
    await new Promise<void>((resolve) => {
      client.ws.on('open', () => resolve());
    });

    // Authenticate (if token is required)
    // await client.authenticate('my-secret-token');

    // Ping
    const pingResult = await client.ping();
    console.log('Ping:', pingResult);

    // Get status
    const status = await client.status();
    console.log('Status:', status);

    // Create a session
    const session = await client.createSession('my-agent', { name: 'Test Agent' });
    console.log('Created session:', session);

    // List sessions
    const sessions = await client.listSessions();
    console.log('Sessions:', sessions);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    client.close();
  }
}

main();
