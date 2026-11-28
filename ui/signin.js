(() => {
  const invite = new URLSearchParams(location.search).get('invite');

  if (invite) {
    api(`invite/${encodeURIComponent(invite)}`).then((s) => {
      $('lead').textContent = "You're invited to join";
      $('title').textContent = s.name;
    }).catch((e) => { $('signin-error').textContent = e.message; });
  }

  function walletStep(user) {
    $('signin').hidden = true;
    $('wallet').hidden = false;
    if (user.wallet) connected(user.wallet.address);
    else $('connect').focus();
  }
  function connected(address) {
    $('wallet-state').textContent = 'Connected ✓';
    $('wallet-box').classList.add('is-on');
    $('wallet-addr').textContent = address;
    $('connect').hidden = true;
    $('continue').hidden = false;
    $('continue').textContent = invite ? 'Join the group' : 'Go to my dashboard';
    $('continue').focus();
  }

  $('signin').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('signin-error').textContent = '';
    try {
      const r = await api('signin', Object.fromEntries(new FormData(e.target)));
      store.token = r.token;
      walletStep(r.user);
    } catch (err) {
      $('signin-error').textContent = err.message;
    }
  });

  $('connect').addEventListener('click', async () => {
    $('connect').disabled = true;
    $('wallet-state').textContent = 'Connecting…';
    try {
      const w = await api('wallet', {});
      await new Promise((r) => setTimeout(r, 900)); // let people see it happen
      connected(w.address);
    } catch (err) {
      $('connect').disabled = false;
      $('wallet-state').textContent = 'Not connected';
      $('wallet-error').textContent = err.message;
    }
  });

  $('continue').addEventListener('click', async () => {
    try {
      if (!invite) return location.assign('dashboard.html');
      await api(`stokvels/${encodeURIComponent(invite)}/join`, {});
      location.assign(`room.html?s=${encodeURIComponent(invite)}`);
    } catch (err) {
      $('wallet-error').textContent = err.message;
    }
  });

  // Already signed in on this tab? Skip straight to the wallet step.
  if (store.token) api('me').then((r) => walletStep(r.user)).catch(() => { store.token = null; });
})();
