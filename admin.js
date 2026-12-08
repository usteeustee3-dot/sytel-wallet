(function () {
  const session = DB.currentUser();
  if (!session) { window.location.href = 'index.html'; return; }
  if (!session.is_admin) { window.location.href = 'dashboard.html'; return; }

  const alertBox = document.getElementById('alert');
  function showAlert(msg, type = 'success') {
    alertBox.textContent = msg;
    alertBox.className = 'alert show alert-' + type;
    setTimeout(() => { alertBox.className = 'alert'; }, 3000);
  }
  function fmt(n) {
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }
  function badge(status) { return `<span class="badge badge-${status}">${status}</span>`; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  }

  document.getElementById('logoutBtn').addEventListener('click', () => {
    DB.clearSession(); window.location.href = 'index.html';
  });

  // ---------- ADD MONEY MODAL ----------
  let modalUserId = null;
  const modal       = document.getElementById('addModal');
  const modalUser   = document.getElementById('modalUser');
  const modalAmount = document.getElementById('modalAmount');

  function openModal(userId) {
    const u = DB.findUserById(userId);
    if (!u) return;
    modalUserId = userId;
    modalUser.textContent = u.full_name + ' — ' + u.email;
    modalAmount.value = '';
    modal.classList.remove('hidden');
    modalAmount.focus();
  }
  function closeModal() {
    modal.classList.add('hidden');
    modalUserId = null;
  }
  document.getElementById('modalCancel').addEventListener('click', closeModal);
  document.getElementById('modalConfirm').addEventListener('click', () => {
    const amount = parseFloat(modalAmount.value);
    if (!amount || amount <= 0) { showAlert('Enter a valid amount.', 'error'); return; }
    const res = DB.addBalance(session.id, modalUserId, amount, 'Admin deposit');
    if (!res.ok) { showAlert(res.error, 'error'); return; }
    showAlert('Added ' + fmt(amount) + ' USDT successfully.');
    closeModal();
    render();
  });

  // ---------- APPROVE MODAL ----------
  let approveWdId = null;
  const approveModal = document.getElementById('approveModal');
  const approveUser  = document.getElementById('approveUser');
  const approveTxid  = document.getElementById('approveTxid');

  document.getElementById('approveCancel').addEventListener('click', () => {
    approveModal.classList.add('hidden');
    approveWdId = null;
  });
  document.getElementById('approveConfirm').addEventListener('click', () => {
    const txid = approveTxid.value.trim();
    const res = DB.approveWithdrawal(approveWdId, txid);
    if (res.ok) {
      showAlert('Withdrawal approved and TXID saved.');
      approveModal.classList.add('hidden');
      approveWdId = null;
      render();
    } else {
      showAlert(res.error, 'error');
    }
  });

  // ---------- render ----------
  function render() {
    renderStats();
    renderUsers();
    renderPending();
    renderAll();
    fillSettings();
  }

  function renderStats() {
    const users = DB.users().filter(u => !u.is_admin);
    const wallets = DB.wallets();
    const pending = DB.withdrawals().filter(w => w.status === 'pending');
    const total = users.reduce((sum, u) => sum + (wallets[u.id]?.balance || 0), 0);
    document.getElementById('statUsers').textContent = users.length;
    document.getElementById('statBalances').textContent = fmt(total);
    document.getElementById('statPending').textContent = pending.length;
  }

  function renderUsers() {
    const users = DB.users().filter(u => !u.is_admin);
    const wallets = DB.wallets();
    const body = document.getElementById('usersBody');
    if (users.length === 0) {
      body.innerHTML = '<tr><td colspan="7" class="muted small">No users yet.</td></tr>';
      return;
    }
    body.innerHTML = users.map(u => {
      const w = wallets[u.id] || { balance: 0, frozen: 0 };
      return `
        <tr>
          <td>${esc(u.full_name)}</td>
          <td>${esc(u.email)}</td>
          <td>${esc(u.country)}</td>
          <td>${esc(u.phone)}</td>
          <td class="amount-pos">${fmt(w.balance)}</td>
          <td class="muted">${fmt(w.frozen)}</td>
          <td><button class="btn btn-success btn-sm" data-add="${u.id}">+ Add</button></td>
        </tr>`;
    }).join('');
    body.querySelectorAll('[data-add]').forEach(btn => {
      btn.addEventListener('click', () => openModal(Number(btn.getAttribute('data-add'))));
    });
  }

  function renderPending() {
    const pending = DB.withdrawals().filter(w => w.status === 'pending');
    const body = document.getElementById('pendingBody');
    if (pending.length === 0) {
      body.innerHTML = '<tr><td colspan="6" class="muted small">No pending withdrawals.</td></tr>';
      return;
    }
    body.innerHTML = pending.map(w => {
      const u = DB.findUserById(w.user_id) || { full_name: 'Unknown' };
      return `
        <tr>
          <td>${fmtDate(w.created_at)}</td>
          <td>${esc(u.full_name)}</td>
          <td class="amount-neg">${fmt(w.amount)} USDT</td>
          <td>${esc(w.network)}</td>
          <td class="small">${esc(w.address || '—')}</td>
          <td>
            <button class="btn btn-success btn-sm" data-approve="${w.id}">Approve</button>
            <button class="btn btn-danger btn-sm" data-cancel="${w.id}">Reject</button>
          </td>
        </tr>`;
    }).join('');
    
    body.querySelectorAll('[data-approve]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-approve'));
        const w = DB.withdrawals().find(x => x.id === id);
        const u = DB.findUserById(w.user_id) || { full_name: 'Unknown' };
        approveWdId = id;
        approveUser.textContent = `Payout ${fmt(w.amount)} USDT to ${u.full_name}`;
        approveTxid.value = '';
        approveModal.classList.remove('hidden');
      });
    });
    
    body.querySelectorAll('[data-cancel]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-cancel'));
        if (!confirm('Reject this withdrawal? The amount will be refunded to the user.')) return;
        const res = DB.cancelWithdrawal(id);
        if (res.ok) { showAlert('Withdrawal rejected and refunded.'); render(); }
        else showAlert(res.error, 'error');
      });
    });
  }

  function renderAll() {
    const list = DB.withdrawals().slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const body = document.getElementById('allBody');
    if (list.length === 0) {
      body.innerHTML = '<tr><td colspan="6" class="muted small">No withdrawals yet.</td></tr>';
      return;
    }
    body.innerHTML = list.map(w => {
      const u = DB.findUserById(w.user_id) || { full_name: 'Unknown' };
      let slipBtn = '—';
      if (w.status === 'completed') {
        const dataStr = JSON.stringify(w).replace(/'/g, "&#39;");
        slipBtn = `<button class="btn btn-ghost btn-sm" onclick='showSlip(${dataStr})'>Receipt</button>`;
      }
      return `
        <tr>
          <td>${fmtDate(w.created_at)}</td>
          <td>${esc(u.full_name)}</td>
          <td>${fmt(w.amount)} USDT</td>
          <td>${esc(w.network)}</td>
          <td>${badge(w.status)}</td>
          <td>${slipBtn}</td>
        </tr>`;
    }).join('');
  }

  function fillSettings() {
    const s = DB.settings();
    document.getElementById('setEmail').value = s.support_email;
    document.getElementById('setTelegram').value = s.support_telegram;
    document.getElementById('setMin').value = s.min_withdrawal;
  }

  document.getElementById('settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const support_email = document.getElementById('setEmail').value.trim();
    const support_telegram = document.getElementById('setTelegram').value.trim();
    const min_withdrawal = parseFloat(document.getElementById('setMin').value);
    if (!support_email || !support_telegram || isNaN(min_withdrawal) || min_withdrawal < 0) {
      showAlert('Please fill all fields with valid values.', 'error');
      return;
    }
    DB.setSettings({ support_email, support_telegram, min_withdrawal });
    showAlert('Settings saved.');
  });

  // ---------- Binance-Style Receipt Modal (Admin) ----------
  window.showSlip = function(w) {
    const u = DB.findUserById(w.user_id) || { full_name: 'Unknown User' };
    const orderId = 'WD' + String(w.id).padStart(8, '0') + Math.floor(Math.random() * 1000);
    const txid = w.txid || 'Pending on-chain confirmation';
    
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e8ecf7;">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: rgba(34,197,94,0.15); border-radius: 50%; margin-bottom: 12px;">
            <span style="color: #22c55e; font-size: 24px;">✓</span>
          </div>
          <h2 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 600;">Withdrawal Successful</h2>
          <div style="font-size: 28px; font-weight: 700; color: #e8ecf7;">-${fmt(w.amount)} <span style="font-size: 16px; color: #8b96b8;">USDT</span></div>
        </div>

        <div style="background: #0f1730; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px;">
            <span style="color: #8b96b8;">User</span>
            <span style="font-weight: 500;">${esc(u.full_name)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px;">
            <span style="color: #8b96b8;">Status</span>
            <span style="color: #22c55e; font-weight: 500;">Completed</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px;">
            <span style="color: #8b96b8;">Network</span>
            <span style="font-weight: 500;">${w.network}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px;">
            <span style="color: #8b96b8;">Date</span>
            <span style="font-weight: 500;">${fmtDate(w.resolved_at)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px;">
            <span style="color: #8b96b8;">Order Number</span>
            <span style="font-weight: 500;">${orderId}</span>
          </div>
          <div style="border-top: 1px dashed #26315a; margin: 16px 0;"></div>
          <div style="margin-bottom: 16px;">
            <div style="color: #8b96b8; font-size: 12px; margin-bottom: 6px;">To Address</div>
            <div style="font-size: 14px; word-break: break-all; line-height: 1.4;">${w.address || 'N/A'}</div>
          </div>
          <div>
            <div style="color: #8b96b8; font-size: 12px; margin-bottom: 6px;">Transaction Hash (TXID)</div>
            <div style="font-size: 14px; word-break: break-all; line-height: 1.4; color: #4f7cff;">${txid}</div>
          </div>
        </div>

        <button class="btn btn-primary btn-block" style="padding: 14px; font-size: 16px;" onclick="document.getElementById('slipModal').classList.add('hidden')">Done</button>
      </div>
    `;
    document.getElementById('slipContent').innerHTML = html;
    document.getElementById('slipModal').classList.remove('hidden');
  };

  render();
})();