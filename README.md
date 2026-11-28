# Team name: [write your team name here]

**Track:** Ayuuto

**Team members:** [full names]

## The pitch

### 1. The problem
*[EXAMPLE STORY, replace with a real one]* Every month, Nomsa hands R500 to her stokvel's treasurer. She trusts her, because everyone does. That's how stokvels work.

It isn't always safe. In 2018, one treasurer made no deposits for eleven months, and her members lost R90,000 ([TimesLive, Dec 2018](https://www.timeslive.co.za/news/south-africa/2018-12-19-stokvel-treasurer-charged-with-stealing-r90000-from-members/)).

And it's big. NASASA estimates more than 11 million South Africans save in stokvels, around R50 billion a year ([EWN, Aug 2025](https://www.ewn.co.za/more-than-11-million-south-africans-are-members-of-stokvels-nasasa); [Daily News, Jul 2025](https://dailynews.co.za/news/south-africa/2025-07-27-stokvels-hold-billions-but-are-they-missing-the-bigger-financial-opportunity--national-savings-month)).

### 2. Why does this still happen?
Two reasons. One: every rand passes through one person, the treasurer. Two: the record of who paid and whose turn it is lives in a notebook or a chat. Whoever holds it can change it.

### 3. The insight
Stokvels don't have a savings problem. They have a trust problem. So the fix isn't a better bank account. It's taking the single point of trust out.

### 4. The solution: Ayuuto
Ayuuto works the way a stokvel already works, in a group chat.
- **Answers reason one:** the money sits in a smart contract on Avalanche, not with a person. The pot can only go to the member whose turn it is.
- **Answers reason two:** members agree the rules in the chat. AI (Gemini) turns the chat or a pasted contract into plain terms. Everyone taps Agree, and only then does the contract deploy. Every payment is a public record.

The AI never writes contract code. It only fills a fixed, tested template, and members approve the terms first.

### 5. How it scales
There's no app to download, because it lives in a chat link and a QR code. Every group brings 10 to 20 members, and most members belong to more than one stokvel. Each new group spreads to the next through its own members. Pricing: [NUMBER: fee, e.g. R10 per member per cycle].

### 6. Close
The community decides the rules. The members approve them. The contract enforces them. Nomsa never has to just trust again.

**Our ask:** [ASK: a pilot stokvel partner, mentorship, or funding].

### Try it
```
npm install
node server/platform.js
```
Open `http://localhost:3200`. Phones on the same Wi-Fi use the address the server prints. Flow: sign in, connect wallet, create a stokvel, share the QR invite, chat, type `propose`, everyone agrees, and the contract deploys and pays out.

**Honest limits:** wallets are created and held by the server for now; members would sign from their own wallets in production. On-chain amounts are small test AVAX on Fuji, not rand. Without test AVAX in the team wallet, the deploy runs in a clearly marked simulation. Server data is in memory.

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
