# Team name: [write your team name here]

**Track:** Ayuuto

**Team members:** [full names]

## The pitch

*A 4-minute script for 4 speakers (~550 words). Read it aloud; it's written for the ear.*

### 1. The problem (0:00–0:55) · Speaker 1
*[EXAMPLE STORY: replace with a real one]*

It's December in Soshanguve. Nomsa has paid R500 into her stokvel every month for a year. Twelve women, one group chat, one treasurer.

Payout day comes, and the money isn't there.

The treasurer stopped depositing months ago. Everyone trusted her, and nobody checked, because nobody *could* check.

This isn't rare. In 2018 a stokvel treasurer was charged after making no deposits for eleven months. Her members lost about R90,000.

`[PAUSE]`

Stokvels are how South Africa saves. More than 11 million people belong to one, and NASASA estimates they save about R50 billion a year.

That's R50 billion protected by a group chat and a handshake.

### 2. Why does this still exist? (0:55–1:20) · Speaker 2
So why, after a hundred years, does a stokvel still depend on one person?

Two reasons.

**One: the rules live in people's heads.** They're agreed in a voice note, scattered across a chat, and remembered differently by each member when there's a dispute.

**Two: the money sits with one person.** Usually it's the treasurer's own account. Members only find out something is wrong on payout day.

### 3. The insight (1:20–1:40) · Speaker 2
Banks have tried stokvel accounts. But they solve the wrong problem.

`[PAUSE]`

**Stokvels don't have a savings problem. They have a trust problem.** And trust doesn't come from a bank. It comes from rules that everyone can see and nobody can change alone.

### 4. The solution: Ayuuto (1:40–3:05) · Speaker 3
That's what Ayuuto does. And it works the way stokvels already work: in a group chat.

To fix those two problems, it does two things.

**First, it turns the rules into something you can see.** Members join the group from a QR code and just talk. Then anyone types "propose". AI reads the chat, or a contract someone pastes in, and fills in a fixed contract template: the amount, the members, the payout order, the rules. A smart contract is a small program that holds money and follows only the rules written into it. The AI never writes that program. It only fills in the blanks.

Every member sees the terms in plain language and taps Agree. Nothing goes live until *everyone* has agreed.

**Second, it takes the money away from any one person.** The contract runs on the Avalanche blockchain. Members pay in, no treasurer holds the money, and every payment is on a public record. Nomsa can check from her phone, any day, that everyone has paid.

When payout day comes, the contract pays the next member in line, exactly as the group agreed.

`[DEMO: group chat → "propose" → everyone agrees → contract → money moves]`

Same group. Same rules. But now the rules enforce themselves.

### 5. How it scales (3:05–3:35) · Speaker 4
And this is just the beginning.

Every stokvel that joins brings 10 to 20 members with it. Members belong to more than one stokvel, so each group introduces us to the next. There's no app to download: it's a link and a QR code. There's no contract to write, because every group reuses the same tested template. So each new group costs us almost nothing.

`[NUMBER: groups or members in testing, or cut this line]`

### 6. Close (3:35–4:00) · Speaker 4
So here's Ayuuto in one line: **the community decides the rules, the members approve them, and the smart contract enforces them.**

`[PAUSE]`

Next December, Nomsa's payout won't depend on anyone remembering, or anyone being honest.

It'll just arrive.

Because a stokvel was always a promise. We just made it one that keeps itself.

**Word count:** ~560 (≈ 4:00 spoken)

### Placeholders to fill
- **Nomsa is an example person.** Find a real stokvel member who lost money and ask their permission, or say "a member like Nomsa" so nobody hears a made-up person as real. The 2018 R90,000 case is real (source below), so keep that line.
- **`[NUMBER: groups or members in testing]`:** say a real pilot number, or cut the line.
- **Business model:** pick one fee (for example, per member per cycle) before Q&A. See question 5.

### Sources
These figures come from the team's pitch research. They were not re-checked for this README.

| Claim in script | Figure | Source (publisher, date) | Status |
|---|---|---|---|
| Stokvel members | "more than 11 million" | NASASA founder Andrew Lukhele, via [EWN, Aug 2025](https://www.ewn.co.za/more-than-11-million-south-africans-are-members-of-stokvels-nasasa) | Survey-reported (NASASA estimate) |
| Annual savings | "about R50 billion a year" (NASASA: "over R49 billion per annum") | NASASA, via [Daily News, Jul 2025](https://dailynews.co.za/news/south-africa/2025-07-27-stokvels-hold-billions-but-are-they-missing-the-bigger-financial-opportunity--national-savings-month) | Survey-reported: say "NASASA estimates" |
| Treasurer case | No deposits for 11 months, about R90,000 | [TimesLive, 19 Dec 2018](https://www.timeslive.co.za/news/south-africa/2018-12-19-stokvel-treasurer-charged-with-stealing-r90000-from-members/) | Verified (news report of a court charge) |
| Banks offer stokvel accounts | — | e.g. [Standard Bank](https://sponsorships.standardbank.com/southafrica/personal/learn/why-you-should-consider-joining-a-stokvel) | Verified (general claim) |

### Likely judge questions
1. *Most stokvel members don't have a crypto wallet. Who will actually use this?* Today the server creates a wallet for each member at sign-in. Next: wallets members control themselves, and a rand-pegged stablecoin so the value doesn't swing.
2. *Does the AI write the smart contract? What if it gets the rules wrong?* No. It only fills a fixed, tested template, every member reads the plain-language terms, and nothing deploys until all of them agree. If the AI is unavailable, a simple text reader fills the template instead.
3. *What happens when a member stops paying?* Honest answer: the contract enforces the members, the amount and the payout order. It shows who hasn't paid, but it can't force a payment or apply a fine yet. That's the next contract feature.
4. *How do members get rand in and out?* The weak spot. The demo uses test AVAX on Avalanche Fuji. Getting rand in and out needs an exchange partner, which comes after a pilot.
5. *How do you make money?* `[DECIDE: e.g. a small fee per member per cycle]`. Say it in one sentence.

### Why it's structured this way
- **Person before number.** Nomsa makes R50 billion feel real, and the real 2018 case backs the story up.
- **The insight sits before the solution.** "A trust problem, not a savings problem" is the line judges remember, so every part of the demo answers it.
- **Two fixes for two causes.** Rules in heads → rules everyone sees and approves. Money with one person → a contract no one person controls.
- **"AI fills a template", not "AI writes a contract".** That's what the code does, and it heads off judge question 2.
- **The close calls back to Nomsa and December,** and keeps the team's tagline word for word.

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
