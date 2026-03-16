/**
 * RPC (Remote Procedure Call) handler for Nano Gateway
 * 
 * Provides a simple JSON-RPC 2.0 compatible interface for method invocation.
 */

export interface RpcRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: any;
}

export interface RpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: any;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
}

export interface RpcMethod {
  /** Method name (e.g., 'status', 'session.create', 'tool.call') */
  name: string;
  /** Method description */
  description?: string;
  /** Method implementation */
  handler: (params?: any) => Promise<any> | any;
}

// Internal interface for methods that need gateway access
interface RpcMethodInternal extends RpcMethod {
  handler: (params?: any, gateway?: any) => Promise<any> | any;
}

/**
 * Create an RPC handler from a list of registered methods
 */
export function createRpcHandler(methods: RpcMethod[] = []) {
  const methodMap = new Map<string, RpcMethod>();
  
  // Register all methods
  for (const method of methods) {
    methodMap.set(method.name, method);
  }

  return async function handleRpc(methodName: string, params?: any): Promise<any> {
    const method = methodMap.get(methodName);
    
    if (!method) {
      throw new Error(`Method not found: ${methodName}`);
    }

    try {
      const result = await method.handler(params);
      return result;
    } catch (error) {
      throw error;
    }
  };
}

/**
 * Built-in gateway methods
 */
export const builtinMethods: RpcMethod[] = [
  {
    name: 'ping',
    description: 'Health check - returns pong',
    handler: () => 'pong',
  },
];

// Internal builtin methods that need gateway access
export function createBuiltinMethods(getClientCount: () => number): RpcMethod[] {
  return [
    {
      name: 'ping',
      description: 'Health check - returns pong',
      handler: () => 'pong',
    },
    {
      name: 'status',
      description: 'Get gateway status',
      handler: () => ({
        status: 'ok',
        timestamp: Date.now(),
        version: '0.1.0',
        clientCount: getClientCount(),
      }),
    },
  ];
}

/**
 * Create a simple session store for managing agent sessions
 */
export interface Session {
  id: string;
  agentId: string;
  createdAt: number;
  lastActivity: number;
  metadata?: Record<string, any>;
}

export function createSessionStore() {
  const sessions = new Map<string, Session>();

  return {
    create(agentId: string, metadata?: Record<string, any>): Session {
      const id = `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const session: Session = {
        id,
        agentId,
        createdAt: Date.now(),
        lastActivity: Date.now(),
        metadata,
      };
      sessions.set(id, session);
      return session;
    },

    get(sessionId: string): Session | undefined {
      return sessions.get(sessionId);
    },

    update(sessionId: string, updates: Partial<Session>): Session | undefined {
      const session = sessions.get(sessionId);
      if (!session) return undefined;
      
      Object.assign(session, updates, { lastActivity: Date.now() });
      return session;
    },

    delete(sessionId: string): boolean {
      return sessions.delete(sessionId);
    },

    list(): Session[] {
      return Array.from(sessions.values());
    },

    count(): number {
      return sessions.size;
    },
  };
}

/**
 * Create session management RPC methods
 */
export function createSessionMethods(store: ReturnType<typeof createSessionStore>): RpcMethod[] {
  return [
    {
      name: 'session.create',
      description: 'Create a new agent session',
      handler: (params: { agentId: string; metadata?: Record<string, any> }) => {
        if (!params?.agentId) {
          throw new Error('agentId is required');
        }
        return store.create(params.agentId, params.metadata);
      },
    },
    {
      name: 'session.get',
      description: 'Get session by ID',
      handler: (params: { sessionId: string }) => {
        if (!params?.sessionId) {
          throw new Error('sessionId is required');
        }
        const session = store.get(params.sessionId);
        if (!session) {
          throw new Error(`Session not found: ${params.sessionId}`);
        }
        return session;
      },
    },
    {
      name: 'session.list',
      description: 'List all sessions',
      handler: () => store.list(),
    },
    {
      name: 'session.delete',
      description: 'Delete a session',
      handler: (params: { sessionId: string }) => {
        if (!params?.sessionId) {
          throw new Error('sessionId is required');
        }
        const deleted = store.delete(params.sessionId);
        return { deleted };
      },
    },
  ];
}
