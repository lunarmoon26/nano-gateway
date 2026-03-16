/**
 * Nano Gateway - Minimal WebSocket Gateway for Agent Communication
 * 
 * A lightweight, single-file gateway implementation.
 * Provides WebSocket RPC for agent sessions, tool calls, and message delivery.
 */

export { GatewayServer, type GatewayServerOptions } from './gateway.js';
export { createRpcHandler, type RpcMethod, type RpcRequest, type RpcResponse } from './rpc.js';
export { startSlackGateway, type SlackGatewayOptions } from './slack.js';
