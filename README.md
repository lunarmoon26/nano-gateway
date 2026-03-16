# Nano Gateway

A minimal gateway that connects Slack to a Pi coding agent (Claude). Send a message in Slack, get a response from Claude.

## How it works

```
Slack message
     │
     ▼
Bolt App (Socket Mode)
     │  resolves session key
     ▼
Agent instance (per session)
     │  pi-agent-core + Claude
     ▼
Reply sent back to Slack
```

Session keys are scoped automatically:
- DMs → `slack:dm:<userId>` (one conversation per user)
- Channel messages → `slack:channel:<channelId>` (shared channel history)
- Threads → `slack:thread:<channelId>:<threadTs>` (isolated thread history)

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy the example and fill in your tokens:

```bash
cp .env .env.local  # or just edit .env directly
```

```env
SLACK_BOT_TOKEN=xoxb-...
SLACK_APP_TOKEN=xapp-...
ANTHROPIC_API_KEY=sk-ant-...
```

### 3. Run

```bash
npm run dev slack
```

---

## Slack App Setup

You need to create a Slack app at https://api.slack.com/apps.

### Step 1 — Create the app

- Click **Create New App** → **From scratch**
- Give it a name and pick your workspace

### Step 2 — Enable Socket Mode

Go to **Settings → Socket Mode** and toggle it on.

Under **App-Level Tokens**, click **Generate Token**, give it a name (e.g. `gateway`), and add the scope:

| Scope | Why |
|-------|-----|
| `connections:write` | Required for Socket Mode |

Copy the generated token — it starts with `xapp-`. This is your `SLACK_APP_TOKEN`.

### Step 3 — Bot token scopes

Go to **OAuth & Permissions → Scopes → Bot Token Scopes** and add:

| Scope | Why |
|-------|-----|
| `chat:write` | Send messages |
| `im:history` | Read DMs |
| `channels:history` | Read messages in public channels |
| `groups:history` | Read messages in private channels (optional) |

### Step 4 — Subscribe to events

Go to **Event Subscriptions** and toggle **Enable Events** on.

Under **Subscribe to bot events**, add:

| Event | Why |
|-------|-----|
| `message.im` | Receive DMs |
| `message.channels` | Receive messages in public channels |
| `message.groups` | Receive messages in private channels (optional) |

### Step 5 — Install the app

Go to **OAuth & Permissions** and click **Install to Workspace**.

After installation, copy the **Bot User OAuth Token** (starts with `xoxb-`). This is your `SLACK_BOT_TOKEN`.

### Step 6 — Invite the bot

In any Slack channel you want to use, type:

```
/invite @your-bot-name
```

DMs work automatically without an invite.

---

## Configuration

To change the model or system prompt, edit the constants at the top of `src/slack.ts`:

```ts
const SYSTEM_PROMPT = `You are a helpful coding assistant.`;
const MODEL = getModel('anthropic', 'claude-sonnet-4-6');
```

Available Anthropic models (from `@mariozechner/pi-ai`):
- `claude-sonnet-4-6` (default)
- `claude-opus-4-6`
- `claude-haiku-4-5-20251001`

---

## Development

```bash
npm run dev slack       # run Slack gateway
npm run build           # compile TypeScript
npm run typecheck       # type-check without building
```

---

## License

MIT
