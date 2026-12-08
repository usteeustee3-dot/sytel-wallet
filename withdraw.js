(function () {
  const session = DB.currentUser();
  if (!session) { window.location.href = 'index.html'; return; }
  if (session.is_admin) { window.location.href = 'admin.html'; return; }
  const user = DB.findUserById(session.id);
  if (!user) { DB.clearSession(); window.location.href = 'index.html'; return; }

  const alertBox    = document.getElementById('alert');
  const formCard    = document.getElementById('formCard');
  const supportCard = document.getElementById('supportCard');
  const availEl     = document.getElementById('availBalance');
  const minNote     = document.getElementById('minNote');
  const form        = document.getElementById('withdrawForm');

  const settings = DB.settings();
  const minWithdraw = Number(settings.min_withdrawal);

  function fmt(n) {
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function showAlert(msg, type = 'error') {
    alertBox.textContent = msg;
    alertBox.className = 'alert show alert-' + type;
  }
  function hideAlert() { alertBox.className = 'alert'; }

  function refreshBalance() {
    const wallet = DB.getWallet(user.id);
    availEl.textContent = fmt(wallet.balance) + ' USDT';
    minNote.textContent = 'Minimum withdrawal: ' + fmt(minWithdraw) + ' USDT';
  }
  refreshBalance();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    hideAlert();

    const amount  = parseFloat(document.getElementById('wdAmount').value);
    const network = document.getElementById('wdNetwork').value;
    const address = document.getElementById('wdAddress').value.trim();

    if (!address) { showAlert('Please enter your wallet address.'); return; }

    const res = DB.requestWithdrawal(user.id, amount, network, address);
    if (!res.ok) { showAlert(res.error); return; }

    // Update the Pending Receipt UI
    document.getElementById('reqId').textContent = '#' + res.withdrawal.id;
    document.getElementById('wdAmountDisplay').textContent = fmt(amount) + ' USDT';
    document.getElementById('wdNetworkDisplay').textContent = network;

    // Setup Support Links
    const tgEl = document.getElementById('supportTelegram');
    const handle = settings.support_telegram.replace('@', '');
    tgEl.href = 'https://t.me/' + handle;

    const emailEl = document.getElementById('supportEmail');
    emailEl.href = 'mailto:' + settings.support_email;
    document.getElementById('supportEmailText').textContent = settings.support_email;

    // Switch Views
    formCard.classList.add('hidden');
    supportCard.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();