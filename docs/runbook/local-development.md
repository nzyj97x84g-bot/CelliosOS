# Runbook: Local Development

## Prerequisites

- Node.js 20+ recommended
- npm (bundled with Node.js)
- Access to required Supabase and Azure/Graph credentials

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create local env file:

```bash
cp .env.example .env.local
```

3. Fill `.env.local` with valid credentials.

## Start Development

```bash
npm run dev
```

Default dev host is configured in `package.json` script.

## Quality Checks

Build check:

```bash
npm run build
```

Lint check:

```bash
npm run lint
```

Domain tests (node:test):

```bash
node --test src/modules/purchasing/tests/*.test.ts
```

## Troubleshooting

- **Auth/profile issues:** verify Supabase env values and `user_profiles` migration state.
- **Graph/Excel failures:** verify Azure credentials and Graph drive/item IDs.
- **Permission errors:** verify profile role/permissions in Supabase.

