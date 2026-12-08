(function () {
  const session = DB.currentUser();
  if (!session) { window.location.href = 'index.html'; return; }
  if (session.is_admin) { window.location.href = 'admin.html'; return; }
  const user = DB.findUserById(session.id);
  if (!user) { DB.clearSession(); window.location.href = 'index.html'; return; }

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

  document.getElementById('userGreeting').textContent = 'Hi, ' + user.full_name.split(' ')[0];
  document.getElementById('logoutBtn').addEventListener('click', () => {
    DB.clearSession(); window.location.href = 'index.html';
  });

  // ---------- Wallet ----------
  const wallet = DB.getWallet(user.id);
  document.getElementById('balanceAmount').innerHTML = fmt(wallet.balance) + ' <span>USDT</span>';
  document.getElementById('frozenAmount').textContent = 'Frozen: ' + fmt(wallet.frozen) + ' USDT';

  document.getElementById('accName').textContent    = user.full_name;
  document.getElementById('accEmail').textContent   = user.email;
  document.getElementById('accCountry').textContent = user.country;
  document.getElementById('accPhone').textContent   = user.phone;

  // ---------- Withdrawals ----------
  const wBody = document.getElementById('withdrawalsBody');
  const withdrawals = DB.getUserWithdrawals(user.id);

  if (withdrawals.length === 0) {
    wBody.innerHTML = '<tr><td colspan="5" class="muted small">No withdrawal requests yet.</td></tr>';
  } else {
    wBody.innerHTML = withdrawals.map(w => {
      let slipBtn = '—';
      if (w.status === 'completed') {
        const dataStr = JSON.stringify(w).replace(/'/g, "&#39;");
        slipBtn = `<button class="btn btn-ghost btn-sm" onclick='showSlip(${dataStr})'>Receipt</button>`;
      }
      return `
        <tr>
          <td>${fmtDate(w.created_at)}</td>
          <td class="amount-neg">-${fmt(w.amount)} USDT</td>
          <td>${w.network}</td>
          <td>${badge(w.status)}</td>
          <td>${slipBtn}</td>
        </tr>`;
    }).join('');
  }

  // ---------- Transactions ----------
  const tBody = document.getElementById('transactionsBody');
  const txs = DB.getUserTransactions(user.id);
  
  if (txs.length === 0) {
    tBody.innerHTML = '<tr><td colspan="6" class="muted small">No transactions yet.</td></tr>';
  } else {
    tBody.innerHTML = txs.map(t => {
      const pos = t.amount >= 0;
      const cls = pos ? 'amount-pos' : 'amount-neg';
      const sign = pos ? '+' : '';
      
      let slipBtn = '—';
      if (t.type === 'withdrawal' && t.status === 'completed') {
        const matchingWd = DB.getUserWithdrawals(user.id).find(w => 
          w.amount === Math.abs(t.amount) && w.status === 'completed'
        );
        if (matchingWd) {
          const dataStr = JSON.stringify(matchingWd).replace(/'/g, "&#39;");
          slipBtn = `<button class="btn btn-ghost btn-sm" onclick='showSlip(${dataStr})'>Receipt</button>`;
        }
      }

      return `
        <tr>
          <td>${fmtDate(t.created_at)}</td>
          <td style="text-transform:capitalize;">${t.type}</td>
          <td class="${cls}">${sign}${fmt(t.amount)} USDT</td>
          <td>${badge(t.status)}</td>
          <td class="muted small">${t.note || '—'}</td>
          <td>${slipBtn}</td>
        </tr>`;
    }).join('');
  }

  // ---------- Binance-Style Receipt Modal ----------
  window.showSlip = function(w) {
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

        <div style="text-align: center; font-size: 12px; color: #8b96b8; margin-bottom: 24px;">
          If you have any questions, please contact Sytel Support.
        </div>

        <button class="btn btn-primary btn-block" style="padding: 14px; font-size: 16px;" onclick="document.getElementById('slipModal').classList.add('hidden')">Done</button>
      </div>
    `;
    document.getElementById('slipContent').innerHTML = html;
    document.getElementById('slipModal').classList.remove('hidden');
  };
})();