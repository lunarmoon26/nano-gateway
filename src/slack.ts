import { App } from '@slack/bolt';
import type { GenericMessageEvent } from '@slack/types';
import { Agent } from '@mariozechner/pi-agent-core';
import { getModel } from '@mariozechner/pi-ai';

const SYSTEM_PROMPT = `You are a helpful coding assistant.`;

const MODEL = getModel('anthropic', 'claude-sonnet-4-6');

// sessionKey → Agent instance (in-memory, resets on restart)
const agentSessions = new Map<string, Agent>();

function resolveSessionKey(event: GenericMessageEvent): string {
  if (event.channel_type === 'im') {
    return `slack:dm:${event.user}`;
  }
  if (event.thread_ts && event.thread_ts !== event.ts) {
    return `slack:thread:${event.channel}:${event.thread_ts}`;
  }
  return `slack:channel:${event.channel}`;
}

function getOrCreateAgent(sessionKey: string): Agent {
  let agent = agentSessions.get(sessionKey);
  if (!agent) {
    agent = new Agent({
      getApiKey: (provider) => process.env[`${provider.toUpperCase()}_API_KEY`],
    });
    agent.setSystemPrompt(SYSTEM_PROMPT);
    agent.setModel(MODEL);
    agentSessions.set(sessionKey, agent);
  }
  return agent;
}

function extractReplyText(messages: any[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === 'assistant') {
      if (typeof msg.content === 'string') return msg.content;
      if (Array.isArray(msg.content)) {
        return msg.content
          .filter((c: any) => c.type === 'text')
          .map((c: any) => c.text as string)
          .join('');
      }
    }
  }
  return '';
}

export interface SlackGatewayOptions {
  botToken: string;
  appToken: string;
}

export async function startSlackGateway(opts: SlackGatewayOptions): Promise<void> {
  const app = new App({
    token: opts.botToken,
    appToken: opts.appToken,
    socketMode: true,
  });

  app.message(async ({ message, say }) => {
    const event = message as GenericMessageEvent;

    // Ignore bot messages and messages without text
    if (event.bot_id || !event.user || !event.text) return;

    const sessionKey = resolveSessionKey(event);
    const agent = getOrCreateAgent(sessionKey);

    let reply = '';
    const unsubscribe = agent.subscribe((e) => {
      if (e.type === 'agent_end') {
        reply = extractReplyText(e.messages as any[]);
      }
    });

    try {
      await agent.prompt(event.text);
    } finally {
      unsubscribe();
    }

    if (reply) {
      const replyOptions: Parameters<typeof say>[0] = { text: reply };
      // Reply in thread for channel messages
      if (event.channel_type !== 'im') {
        (replyOptions as any).thread_ts = event.thread_ts ?? event.ts;
      }
      await say(replyOptions);
    }
  });

  await app.start();
  console.log('Slack gateway connected (Socket Mode)');
}
