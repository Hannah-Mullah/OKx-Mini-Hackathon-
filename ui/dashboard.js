(() => {
  if (!store.token) return signedOut();

  async function invite(id, name) {
    const box = $('invite');
    box.hidden = false;
    await showInvite(box, id, name);
    box.focus();
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function card(s) {
    const li = el('li', 'stokvel-card');
    const open = el('a', 'btn-soft btn-solid', 'Open group');
    open.href = `room.html?s=${encodeURIComponent(s.id)}`;
    const inv = el('button', 'btn-soft', 'Invite');
    inv.type = 'button';
    inv.onclick = () => invite(s.id, s.name);
    const actions = el('div', 'invite-actions');
    actions.append(open, inv);
    li.append(
      el('span', `phase phase--${s.phase}`, PHASES[s.phase]),
      el('h3', null, s.name),
      el('p', 'stokvel-meta', `R${s.amountZar} a month · ${s.members} member${s.members === 1 ? '' : 's'}`),
      actions,
    );
    return li;
  }

  async function load() {
    try {
      const { user, stokvels } = await api('me');
      if (!user.wallet) return location.replace('signin.html');
      $('who').textContent = user.name;
      $('hello').textContent = `Hello, ${user.name}`;
      $('wallet').textContent = user.wallet.address;
      $('list').replaceChildren(...(stokvels.length ? stokvels.map(card) : [el('li', 'stokvel-empty', "You don't have a stokvel yet. Create your first one below.")]));
    } catch (err) {
      if (err.status === 401) return signedOut();
      $('list').replaceChildren(el('li', 'stokvel-empty', err.message));
    }
  }

  $('create').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('create-error').textContent = '';
    const data = Object.fromEntries(new FormData(e.target));
    try {
      const { id } = await api('stokvels', { name: data.name, amountZar: Number(data.amountZar) });
      await load();
      await invite(id, data.name.trim());
      e.target.reset();
    } catch (err) {
      $('create-error').textContent = err.message;
    }
  });

  $('signout').onclick = () => { store.token = null; location.assign('signin.html'); };
  load();
  setInterval(load, 5000);
})();
