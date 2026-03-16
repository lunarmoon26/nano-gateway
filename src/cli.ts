#!/usr/bin/env node

/**
 * Nano Gateway CLI
 * 
 * Command-line interface for running and managing the Nano Gateway.
 */

import 'dotenv/config';
import { Command } from 'commander';
import { GatewayServer } from './gateway.js';
import { builtinMethods, createSessionStore, createSessionMethods } from './rpc.js';
import { startSlackGateway } from './slack.js';

const program = new Command();

program
  .name('nano-gateway')
  .description('Minimal WebSocket Gateway for Agent Communication')
  .version('0.1.0');

program
  .command('run')
  .description('Run the gateway server')
  .option('-p, --port <number>', 'Port to listen on', '18789')
  .option('-h, --host <string>', 'Host to bind to', '127.0.0.1')
  .option('-t, --token <string>', 'Authentication token (optional)')
  .option('-v, --verbose', 'Enable verbose logging', false)
  .action(async (options) => {
    const port = parseInt(options.port, 10);
    
    // Create session store and methods
    const sessionStore = createSessionStore();
    const sessionMethods = createSessionMethods(sessionStore);
    const methods = [...builtinMethods, ...sessionMethods];

    const gateway = new GatewayServer({
      port,
      host: options.host,
      token: options.token,
      verbose: options.verbose,
      methods,
    });

    // Handle shutdown signals
    const shutdown = async (signal: string) => {
      console.log(`\nReceived ${signal}, shutting down...`);
      await gateway.stop();
      process.exit(0);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    try {
      await gateway.start();
      console.log(`Nano Gateway running at ws://${options.host}:${port}/gateway`);
      console.log('Press Ctrl+C to stop');
    } catch (error) {
      console.error('Failed to start gateway:', error);
      process.exit(1);
    }
  });

program
  .command('health')
  .description('Check gateway health')
  .option('-u, --url <string>', 'Gateway URL', 'ws://127.0.0.1:18789')
  .action(async (options) => {
    console.log('Health check not yet implemented');
    console.log('Gateway URL:', options.url);
  });

program
  .command('status')
  .description('Show gateway status')
  .option('-u, --url <string>', 'Gateway URL', 'ws://127.0.0.1:18789')
  .option('--json', 'Output as JSON', false)
  .action(async (options) => {
    console.log('Status command not yet implemented');
    console.log('Gateway URL:', options.url);
  });

program
  .command('slack')
  .description('Start Slack gateway (Socket Mode)')
  .option('--bot-token <string>', 'Slack bot token', process.env.SLACK_BOT_TOKEN)
  .option('--app-token <string>', 'Slack app-level token for Socket Mode', process.env.SLACK_APP_TOKEN)
  .action(async (options) => {
    const botToken = options.botToken;
    const appToken = options.appToken;

    if (!botToken) {
      console.error('Missing Slack bot token. Set SLACK_BOT_TOKEN or pass --bot-token');
      process.exit(1);
    }
    if (!appToken) {
      console.error('Missing Slack app token. Set SLACK_APP_TOKEN or pass --app-token');
      process.exit(1);
    }

    const shutdown = (signal: string) => {
      console.log(`\nReceived ${signal}, shutting down...`);
      process.exit(0);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    try {
      await startSlackGateway({ botToken, appToken });
    } catch (error) {
      console.error('Failed to start Slack gateway:', error);
      process.exit(1);
    }
  });

// Parse and run
program.parse();
