/* ============================================================
   SYTEL WALLET BROKER — store.js
   ============================================================ */

const DB = {
  _get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  },
  _set(key, value) { localStorage.setItem(key, JSON.stringify(value)); },

  users()        { return this._get('sytel_users', []); },
  setUsers(v)    { this._set('sytel_users', v); },
  wallets()      { return this._get('sytel_wallets', {}); },
  setWallets(v)  { this._set('sytel_wallets', v); },
  withdrawals()  { return this._get('sytel_withdrawals', []); },
  setWithdrawals(v) { this._set('sytel_withdrawals', v); },
  transactions() { return this._get('sytel_transactions', []); },
  setTransactions(v) { this._set('sytel_transactions', v); },

  settings() {
    return this._get('sytel_settings', {
      support_email: 'support@sytelwallet.com',
      support_telegram: '@SytelWalletSupport',
      min_withdrawal: 10
    });
  },
  setSettings(v) { this._set('sytel_settings', v); },

  currentUser()  { return this._get('sytel_session', null); },
  setSession(u)  { this._set('sytel_session', u); },
  clearSession() { localStorage.removeItem('sytel_session'); },

  init() {
    const users = this.users();
    if (users.length === 0) {
      const admin = {
        id: 1,
        full_name: 'Administrator',
        email: 'admin@sytelwallet.com',
        country: '—',
        phone: '—',
        password: 'Admin123!',
        is_admin: true,
        created_at: new Date().toISOString()
      };
      users.push(admin);
      this.setUsers(users);
      const wallets = this.wallets();
      wallets[admin.id] = { balance: 0, frozen: 0 };
      this.setWallets(wallets);
    }
  },

  _nextId(list) {
    return list.length ? Math.max(...list.map(x => x.id)) + 1 : 1;
  },

  findUserByEmail(email) {
    return this.users().find(u => u.email.toLowerCase() === email.toLowerCase());
  },
  findUserById(id) {
    return this.users().find(u => u.id === id);
  },

  createUser({ full_name, email, country, phone, password }) {
    const users = this.users();
    if (this.findUserByEmail(email)) return { ok: false, error: 'Email already registered' };
    const user = {
      id: this._nextId(users),
      full_name, email, country, phone, password,
      is_admin: false,
      created_at: new Date().toISOString()
    };
    users.push(user);
    this.setUsers(users);
    const wallets = this.wallets();
    wallets[user.id] = { balance: 0, frozen: 0 };
    this.setWallets(wallets);
    return { ok: true, user };
  },

  getWallet(userId) {
    const wallets = this.wallets();
    return wallets[userId] || { balance: 0, frozen: 0 };
  },

  addBalance(adminId, userId, amount, note = 'Admin deposit') {
    const admin = this.findUserById(adminId);
    if (!admin || !admin.is_admin) return { ok: false, error: 'Only admin can add money' };
    amount = Number(amount);
    if (!amount || amount <= 0) return { ok: false, error: 'Invalid amount' };
    const wallets = this.wallets();
    if (!wallets[userId]) wallets[userId] = { balance: 0, frozen: 0 };
    wallets[userId].balance += amount;
    this.setWallets(wallets);
    this._logTx(userId, 'deposit', amount, 'completed', note);
    return { ok: true, balance: wallets[userId].balance };
  },

  requestWithdrawal(userId, amount, network, address) {
    amount = Number(amount);
    const min = Number(this.settings().min_withdrawal);
    if (!amount || amount < min) return { ok: false, error: `Minimum withdrawal is ${min} USDT` };
    const wallets = this.wallets();
    const w = wallets[userId] || { balance: 0, frozen: 0 };
    if (w.balance < amount) return { ok: false, error: 'Insufficient balance' };
    w.balance -= amount;
    w.frozen += amount;
    wallets[userId] = w;
    this.setWallets(wallets);
    const withdrawals = this.withdrawals();
    const wd = {
      id: this._nextId(withdrawals),
      user_id: userId,
      amount,
      network: network || 'TRC20',
      address: address || '',
      status: 'pending',
      txid: '',
      created_at: new Date().toISOString(),
      resolved_at: null
    };
    withdrawals.push(wd);
    this.setWithdrawals(withdrawals);
    this._logTx(userId, 'withdrawal', -amount, 'pending', `Withdrawal request #${wd.id}`);
    return { ok: true, withdrawal: wd };
  },

  approveWithdrawal(wdId, txid = '') {
    const list = this.withdrawals();
    const wd = list.find(x => x.id === wdId);
    if (!wd || wd.status !== 'pending') return { ok: false, error: 'Not found or not pending' };
    const wallets = this.wallets();
    const w = wallets[wd.user_id];
    w.frozen -= wd.amount;
    if (w.frozen < 0) w.frozen = 0;
    this.setWallets(wallets);
    wd.status = 'completed';
    wd.resolved_at = new Date().toISOString();
    wd.txid = txid;
    this.setWithdrawals(list);
    const txs = this.transactions().map(t =>
      (t.user_id === wd.user_id && t.type === 'withdrawal' && t.status === 'pending' && Math.abs(t.amount) === wd.amount)
        ? { ...t, status: 'completed' } : t
    );
    this.setTransactions(txs);
    return { ok: true };
  },

  cancelWithdrawal(wdId) {
    const list = this.withdrawals();
    const wd = list.find(x => x.id === wdId);
    if (!wd || wd.status !== 'pending') return { ok: false, error: 'Not found or not pending' };
    const wallets = this.wallets();
    const w = wallets[wd.user_id];
    w.frozen -= wd.amount;
    if (w.frozen < 0) w.frozen = 0;
    w.balance += wd.amount;
    this.setWallets(wallets);
    wd.status = 'cancelled';
    wd.resolved_at = new Date().toISOString();
    this.setWithdrawals(list);
    const txs = this.transactions().map(t =>
      (t.user_id === wd.user_id && t.type === 'withdrawal' && t.status === 'pending' && Math.abs(t.amount) === wd.amount)
        ? { ...t, status: 'cancelled' } : t
    );
    this.setTransactions(txs);
    this._logTx(wd.user_id, 'refund', wd.amount, 'completed', `Refund for cancelled withdrawal #${wd.id}`);
    return { ok: true };
  },

  _logTx(userId, type, amount, status, note = '') {
    const txs = this.transactions();
    txs.push({
      id: this._nextId(txs),
      user_id: userId,
      type, amount, status, note,
      created_at: new Date().toISOString()
    });
    this.setTransactions(txs);
  },

  getUserTransactions(userId) {
    return this.transactions()
      .filter(t => t.user_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },
  getUserWithdrawals(userId) {
    return this.withdrawals()
      .filter(w => w.user_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
};

DB.init();