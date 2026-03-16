import { WebSocketServer, WebSocket } from 'ws';
import { createRpcHandler, createBuiltinMethods, type RpcMethod, type RpcRequest, type RpcResponse } from './rpc.js';
import { createServer, type IncomingMessage, type Server } from 'http';
import { parse as parseUrl } from 'url';

export interface GatewayServerOptions {
  /** Port to listen on (default: 18789) */
  port?: number;
  /** Host to bind to (default: '127.0.0.1' for loopback) */
  host?: string;
  /** Shared secret token for authentication */
  token?: string;
  /** Enable verbose logging */
  verbose?: boolean;
  /** RPC methods to register */
  methods?: RpcMethod[];
}

interface ClientConnection {
  ws: WebSocket;
  authenticated: boolean;
  id: string;
}

export class GatewayServer {
  private server: Server;
  private wss: WebSocketServer;
  private options: Required<GatewayServerOptions>;
  private clients: Map<string, ClientConnection>;
  private rpcHandler: ReturnType<typeof createRpcHandler>;
  private connectionIdCounter: number = 0;

  constructor(options: GatewayServerOptions = {}) {
    this.options = {
      port: options.port ?? 18789,
      host: options.host ?? '127.0.0.1',
      token: options.token ?? '',
      verbose: options.verbose ?? false,
      methods: options.methods ?? [],
    };

    this.clients = new Map();
    // Create builtin methods with access to client count
    const builtinMethods = createBuiltinMethods(() => this.clients.size);
    const allMethods = [...builtinMethods, ...this.options.methods];
    this.rpcHandler = createRpcHandler(allMethods);
    
    // Create HTTP server (for health checks and potential future HTTP endpoints)
    this.server = createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', clients: this.clients.size }));
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });

    // Create WebSocket server
    this.wss = new WebSocketServer({ 
      noServer: true,
      maxPayload: 10 * 1024 * 1024, // 10MB max message size
    });

    this.setupServer();
    this.log(`Nano Gateway initialized (port: ${this.options.port}, host: ${this.options.host})`);
  }

  private setupServer(): void {
    this.server.on('upgrade', (request: IncomingMessage, socket: any, head: Buffer) => {
      const pathname = parseUrl(request.url || '').pathname;
      
      if (pathname === '/gateway') {
        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    });

    this.wss.on('connection', (ws: WebSocket, request: IncomingMessage) => {
      this.handleConnection(ws, request);
    });
  }

  private handleConnection(ws: WebSocket, request: IncomingMessage): void {
    const clientId = `client-${++this.connectionIdCounter}`;
    const client: ClientConnection = {
      ws,
      authenticated: false,
      id: clientId,
    };

    this.clients.set(clientId, client);
    this.log(`Client connected: ${clientId} from ${request.socket.remoteAddress}`);

    ws.on('message', (data: Buffer) => {
      this.handleMessage(client, data);
    });

    ws.on('close', () => {
      this.clients.delete(clientId);
      this.log(`Client disconnected: ${clientId}`);
    });

    ws.on('error', (error) => {
      this.log(`Client error (${clientId}): ${error.message}`);
    });

    // Send welcome message
    ws.send(JSON.stringify({
      type: 'welcome',
      clientId,
      protocolVersion: '1.0.0',
    }));
  }

  private handleMessage(client: ClientConnection, data: Buffer): void {
    let message: any;
    
    try {
      message = JSON.parse(data.toString('utf-8'));
    } catch (error) {
      client.ws.send(JSON.stringify({
        type: 'error',
        error: 'Invalid JSON',
      }));
      return;
    }

    // Handle authentication
    if (message.type === 'auth') {
      this.handleAuth(client, message);
      return;
    }

    // Require authentication for RPC calls
    if (!client.authenticated && this.options.token) {
      client.ws.send(JSON.stringify({
        type: 'error',
        error: 'Authentication required',
      }));
      return;
    }

    // Handle RPC calls
    if (message.type === 'rpc') {
      this.handleRpc(client, message);
      return;
    }

    this.log(`Unknown message type from ${client.id}: ${message.type}`);
  }

  private handleAuth(client: ClientConnection, message: any): void {
    if (!this.options.token) {
      // No token required, authenticate automatically
      client.authenticated = true;
      client.ws.send(JSON.stringify({
        type: 'auth',
        success: true,
      }));
      this.log(`Client ${client.id} authenticated (no token required)`);
      return;
    }

    if (message.token === this.options.token) {
      client.authenticated = true;
      client.ws.send(JSON.stringify({
        type: 'auth',
        success: true,
      }));
      this.log(`Client ${client.id} authenticated successfully`);
    } else {
      client.ws.send(JSON.stringify({
        type: 'auth',
        success: false,
        error: 'Invalid token',
      }));
      this.log(`Client ${client.id} authentication failed`);
    }
  }

  private async handleRpc(client: ClientConnection, message: RpcRequest): Promise<void> {
    const { id, method, params } = message;

    try {
      const result = await this.rpcHandler(method, params);
      
      const response: RpcResponse = {
        jsonrpc: '2.0',
        id,
        result,
      };

      client.ws.send(JSON.stringify(response));
      this.log(`RPC ${method} completed for ${client.id}`);
    } catch (error) {
      const response: RpcResponse = {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32000,
          message: error instanceof Error ? error.message : 'Unknown error',
        },
      };

      client.ws.send(JSON.stringify(response));
      this.log(`RPC ${method} failed for ${client.id}: ${error}`);
    }
  }

  /**
   * Start the gateway server
   */
  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.listen(this.options.port, this.options.host, (error?: Error) => {
        if (error) {
          reject(error);
        } else {
          this.log(`Gateway listening on ws://${this.options.host}:${this.options.port}/gateway`);
          resolve();
        }
      });
    });
  }

  /**
   * Stop the gateway server
   */
  async stop(): Promise<void> {
    return new Promise((resolve) => {
      // Close all client connections
      for (const client of this.clients.values()) {
        client.ws.close();
      }
      this.clients.clear();

      // Close WebSocket server
      this.wss.close(() => {
        // Close HTTP server
        this.server.close(() => {
          this.log('Gateway stopped');
          resolve();
        });
      });
    });
  }

  /**
   * Register a new RPC method
   */
  registerMethod(method: RpcMethod): void {
    this.rpcHandler = createRpcHandler([...this.options.methods, method]);
    this.options.methods.push(method);
    this.log(`Registered RPC method: ${method.name}`);
  }

  /**
   * Get the number of connected clients
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * Broadcast a message to all authenticated clients
   */
  broadcast(message: object): void {
    const data = JSON.stringify(message);
    for (const client of this.clients.values()) {
      if (client.authenticated && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(data);
      }
    }
  }

  private log(message: string): void {
    if (this.options.verbose) {
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] ${message}`);
    }
  }
}
