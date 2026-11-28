(() => {
  const id = new URLSearchParams(location.search).get('s');
  if (!id) return location.replace('dashboard.html');
  // An invite link opened without signing in goes through sign-in first.
  if (!store.token) return location.replace(`signin.html?invite=${encodeURIComponent(id)}`);

  const base = `stokvels/${encodeURIComponent(id)}`;
  const seen = new Set();
  let S = null;

  const colour = (userId) => `who-${(S.members.findIndex((m) => m.id === userId) % 6) + 1}`;
  const safeLink = (url) => /^https:\/\/testnet\.snowtrace\.io\//.test(url);
  function linkTo(url, text) {
    if (!safeLink(url)) return el('span', null, text);
    const a = el('a', 'tx-link', `${text} ↗`);
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    return a;
  }

  function renderChat() {
    const box = $('messages');
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    let added = false;
    for (const m of S.messages) {
      if (seen.has(m.id)) continue;
      seen.add(m.id); added = true;
      if (m.from === 'system') { box.append(el('p', 'sys', m.text)); continue; }
      const me = S.members.find((x) => x.isMe)?.id === m.from;
      const b = el('div', `msg-b ${me ? 'is-me' : m.from === 'bot' ? 'is-bot' : ''}`);
      if (!me) b.append(el('strong', m.from === 'bot' ? 'who-bot' : colour(m.from), m.name));
      b.append(el('span', 'msg-text', m.text));
      if (m.link) b.append(linkTo(m.link.url, m.link.title));
      b.append(el('time', null, m.time));
      box.append(b);
    }
    $('typing').hidden = !S.typing;
    if (added && atBottom) box.scrollTop = box.scrollHeight;
  }

  function renderContract() {
    const v = S.version;
    const view = $('contract-view');
    $('ai-note').textContent = S.ai === 'claude' ? 'Claude reads the text and fills the contract template.' : S.ai === 'gemini' ? 'Gemini reads the text and fills the contract template.' : 'No AI key is set, so a simple text reader fills the contract template.';
    $('paste-box').hidden = S.phase === 'deploying' || S.phase === 'live';
    if (!v) {
      view.replaceChildren(el('p', 'empty', S.members.length < 2 ? 'Invite at least one more member, then draft the contract.' : 'No contract yet. Chat about the rules, then draft it.'));
      return;
    }
    if (!view.dataset.version || view.dataset.version !== String(v.n)) $('paste-box').open = false;
    view.dataset.version = String(v.n);

    const card = el('article', 'doc');
    card.append(el('p', 'doc-kicker', `Version ${v.n} · drafted by ${v.proposedBy} · read by ${({ claude: 'Claude', gemini: 'Gemini' })[v.source] || 'text reader'}`));
    card.append(el('p', 'doc-amount', `R${v.amountZar} / month`));
    card.append(el('h3', null, 'Payout order'));
    const order = el('ol');
    v.orderNames.forEach((n) => order.append(el('li', null, n)));
    card.append(order, el('h3', null, 'Rules'));
    const rules = el('ul');
    v.rules.forEach((r) => rules.append(el('li', null, r)));
    card.append(rules);
    card.append(el('p', 'hint', 'On-chain, the contract enforces the members, one equal payment each, and the payout order. The other rules are the group\'s agreement. Payments use a small amount of test AVAX on Avalanche Fuji.'));
    if (v.note) card.append(el('p', 'hint', v.note));

    const status = el('ul', 'agreements');
    S.members.forEach((m) => {
      const li = el('li');
      const done = m.agreed || S.phase === 'live';
      li.append(el('span', null, m.isMe ? `${m.name} (you)` : m.name), el('span', done ? 'ok' : 'wait', done ? 'Agreed ✓' : 'Waiting'));
      status.append(li);
    });
    card.append(status);

    const me = S.members.find((m) => m.isMe);
    if (S.phase === 'review') {
      const btn = el('button', 'btn-submit', me.agreed ? 'You agreed ✓' : `I agree to version ${v.n}`);
      btn.type = 'button';
      btn.disabled = me.agreed;
      btn.onclick = () => act(`${base}/agree`, { version: v.n });
      card.append(btn);
    }
    if (S.chain) {
      const progress = el('ol', 'steps');
      S.chain.steps.forEach((s) => { const li = el('li'); li.append(s.url ? linkTo(s.url, s.text) : el('span', null, s.text)); progress.append(li); });
      if (S.phase === 'deploying') progress.append(el('li', 'working', 'Working…'));
      card.append(el('h3', null, 'Deployment'), progress);
      if (S.chain.contractAddress) {
        const box = el('div', 'contract-box');
        box.append(el('span', null, S.chain.mode === 'live' ? 'Contract on Avalanche Fuji' : 'Simulated contract (not on a blockchain)'), el('code', null, S.chain.contractAddress));
        if (S.chain.contractUrl) box.append(linkTo(S.chain.contractUrl, 'View on Snowtrace'));
        card.append(box);
      }
      if (S.chain.error) card.append(el('p', 'error', S.chain.error));
    }
    view.replaceChildren(card);
  }

  const lastBalance = new Map();
  function account(key, name, sub, balance, mine) {
    const li = el('li', mine ? 'account is-me' : 'account');
    const info = el('div');
    info.append(el('strong', null, name), el('code', null, sub));
    const value = el('span', 'balance', avax(balance));
    const before = lastBalance.get(key);
    if (before !== undefined && before !== balance) li.classList.add(Number(balance) > Number(before) ? 'flash-up' : 'flash-down');
    lastBalance.set(key, balance);
    li.append(info, value);
    return li;
  }
  function renderMoney() {
    const c = S.chain;
    const mode = $('mode');
    if (!c) { mode.textContent = 'Nothing deployed yet'; mode.className = 'mode'; }
    else if (c.mode === 'live') { mode.textContent = 'LIVE on Avalanche Fuji (test AVAX)'; mode.className = 'mode mode--live'; }
    else { mode.textContent = `SIMULATED: no real transactions${c.reason ? `. ${c.reason}.` : ''}`; mode.className = 'mode mode--sim'; }
    $('accounts').replaceChildren(
      ...S.members.map((m) => account(m.id, m.isMe ? `${m.name} (you)` : m.name, shortAddr(m.address), m.balance, m.isMe)),
      account('vault', 'Vault (the contract)', c?.contractAddress ? shortAddr(c.contractAddress) : 'not created', c?.vaultBalance || '0', false),
    );
    const rows = (c?.transfers || []).map((t) => {
      const li = el('li');
      li.append(el('span', null, `${t.from} → ${t.to}`), el('strong', null, avax(t.amount)));
      if (t.url) li.append(linkTo(t.url, 'tx'));
      return li;
    }).reverse();
    $('transfers').replaceChildren(...(rows.length ? rows : [el('li', 'empty', 'No transfers yet')]));
  }

  function render() {
    $('group-name').textContent = S.name;
    $('avatar').textContent = S.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    $('group-sub').textContent = `${S.members.length} members · ${S.members.map((m) => (m.isMe ? 'You' : m.name)).join(', ')}`;
    $('who').textContent = S.members.find((m) => m.isMe)?.name || '';
    renderChat(); renderContract(); renderMoney();
  }

  async function act(path, body) {
    $('contract-error').textContent = '';
    try { await api(path, body); }
    catch (err) { if (err.status === 401) return signedOut(); $('contract-error').textContent = err.message; }
  }

  // ---------------- composer
  $('compose').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('text').value.trim();
    if (!text) return;
    $('text').value = '';
    try { await api(`${base}/chat`, { text }); }
    catch (err) { $('text').value = text; $('contract-error').textContent = err.message; }
  });

  // ---------------- voice (browser speech recognition)
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const hint = (msg) => { $('mic-hint').hidden = false; $('mic-hint').textContent = msg; };
  let listening = null;
  $('mic').addEventListener('click', () => {
    if (!Speech || !window.isSecureContext) {
      $('text').focus();
      return hint("The in-page mic only works on this laptop (localhost) or over https. On a phone, tap your keyboard's mic.");
    }
    if (listening) return listening.stop();
    const rec = new Speech();
    rec.lang = 'en-ZA';
    rec.interimResults = true;
    rec.onresult = (e) => { $('text').value = [...e.results].map((r) => r[0].transcript).join(''); };
    rec.onerror = (e) => hint(`Mic problem: ${e.error}. You can type instead.`);
    rec.onend = () => { listening = null; $('mic').setAttribute('aria-pressed', 'false'); $('text').focus(); };
    listening = rec;
    $('mic').setAttribute('aria-pressed', 'true');
    hint('Listening… tap the mic again to stop, then press send.');
    rec.start();
  });

  // ---------------- contract input
  $('file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 60000) { $('contract-error').textContent = 'That file is too big. Use a text file under 60 KB.'; return; }
    $('paste').value = (await f.text()).slice(0, 20000);
  });
  $('draft-text').onclick = () => {
    if (!$('paste').value.trim()) { $('contract-error').textContent = 'Paste the contract text first.'; return; }
    act(`${base}/contract`, { text: $('paste').value });
  };
  $('draft-chat').onclick = () => act(`${base}/contract`, {});

  // ---------------- tabs (phones) and invite
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    document.body.dataset.tab = b.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  document.body.dataset.tab = 'chat';
  $('invite-open').onclick = async () => { await showInvite($('invite'), id, S.name); $('dialog').showModal(); };

  // ---------------- live updates
  api(base).then((s) => {
    S = s; render();
    const es = new EventSource(`/events?s=${encodeURIComponent(id)}&token=${encodeURIComponent(store.token)}`);
    es.onmessage = (e) => { S = JSON.parse(e.data); render(); };
  }).catch((err) => {
    if (err.status === 401) return signedOut();
    if (err.status === 403) return location.replace(`signin.html?invite=${encodeURIComponent(id)}`);
    $('group-name').textContent = err.message;
  });
})();
