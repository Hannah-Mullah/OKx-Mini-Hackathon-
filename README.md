# Team name: [write your team name here]

**Track:** Stokvel Vault

**Team members:** [full names]

## The problem

Stokvel members save together by trusting whoever holds the money and keeps the record, usually in cash, a personal bank account and a chat group. If that person makes a mistake, delays a payout or disappears with the pot, the others have little proof of who paid and whose turn it is.

## Why this needs a blockchain

The money and the rules sit in a contract that no single member, including the organiser or our bot, can quietly change. Every payment and payout is a public record that all members can check, and the pot can only be paid to the person whose turn it is. A spreadsheet can be edited by whoever owns it and cannot hold the money.

## What the contract does

[`contracts/StokvelVault.sol`](contracts/StokvelVault.sol) is a rotating savings club with up to 8 members.

| Function | Who may call it | What it does |
|---|---|---|
| constructor(amount, members) | Deployer | Fixes the amount per round and the payout order. Refuses 0 or more than 8 members, and duplicates. |
| `accept()` | Listed members only | A member signs the agreement from their own wallet. |
| `contribute()` | Listed members who have signed | Pays exactly the agreed amount, once per round. |
| `payout()` | Anyone, once everyone has paid | Sends the whole pot to the member whose turn it is, in list order, and starts the next round. |

**Access control:** only listed members can sign or pay. `payout()` is open to anyone on purpose, because the recipient is fixed by the contract. The round number is updated before money is sent, which blocks re-entry.

**What it does not do yet:** it enforces members, amount and payout order only. Other rules agreed in the chat are shown to members but not enforced on-chain. It has no handling for a member who stops paying.

## Deployed on Avalanche Fuji

- Contract address: [paste it here]
- Transaction hashes (at least two): [paste them here]

## How to run it

```
npm install
cp .env.example .env     (on Windows: copy .env.example .env)
npm test
npm run deploy
npm run interact
```

Put your test wallet key in `.env`. Never upload `.env` to GitHub.

`npm run interact` signs, pays and pays out with the deploying wallet as the only member.

## The app

A WhatsApp-style group chat where members agree on a contract before it is created. It is our own web app, not connected to WhatsApp.

```
node server/platform.js
```

Then open http://localhost:3200. The flow is: sign in, connect a wallet, create a stokvel, invite members by QR code, chat, draft the contract, everyone agrees, the contract is created and round 1 is paid out.

- Without a funded team wallet (or with `SIMULATE_CHAIN=1`), the blockchain steps are **simulated** and labelled as such.
- With `ANTHROPIC_API_KEY` set, Claude reads the chat to fill in the amount, payout order and rules. Without it, a simple text reader does. The AI never writes contract code.
- With Gmail settings in `.env`, members who gave an email address receive the contract.

`npm run demo` runs an earlier, simpler two-device version on port 3000.

## Demo limits

- Each member's wallet is a test wallet held by our server. In production, members would sign from their own wallets.
- Sign-in is phone number and PIN with no SMS check.
- On-chain amounts are small test AVAX, not rand.
- Everything is kept in memory, so restarting the server clears it.
