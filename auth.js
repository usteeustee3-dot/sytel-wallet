/* ============================================================
   SYTEL WALLET BROKER — auth.js
   ============================================================ */

// --- YOUR EMAILJS KEYS ---
const EMAILJS_PUBLIC_KEY = '-dZaHhV4DH07fqXZ_';
const EMAILJS_SERVICE_ID = 'service_sytel';
const EMAILJS_TEMPLATE_ID = 'template_qprcgb7';
// -------------------------

(function () {
  const session = DB.currentUser();
  if (session) {
    window.location.href = session.is_admin ? 'admin.html' : 'dashboard.html';
    return;
  }

  const loginView    = document.getElementById('loginView');
  const registerView = document.getElementById('registerView');
  const alertBox     = document.getElementById('alert');

  // Initialize EmailJS
  if (typeof emailjs !== 'undefined') {
    emailjs.init(EMAILJS_PUBLIC_KEY);
  }

  let currentOtp = null;
  let isOtpSent = false;

  document.getElementById('showRegister').addEventListener('click', (e) => {
    e.preventDefault();
    loginView.classList.add('hidden');
    registerView.classList.remove('hidden');
    hideAlert();
  });

  document.getElementById('showLogin').addEventListener('click', (e) => {
    e.preventDefault();
    registerView.classList.add('hidden');
    loginView.classList.remove('hidden');
    hideAlert();
  });

  function showAlert(msg, type = 'error') {
    alertBox.textContent = msg;
    alertBox.className = 'alert show alert-' + type;
  }
  function hideAlert() { alertBox.className = 'alert'; }

  // ---------- Auto-fill phone code based on Country selection ----------
  document.getElementById('regCountry').addEventListener('change', function () {
    const val = this.value;
    const codeSelect = document.getElementById('regCountryCode');
    if (val && val.includes('|')) {
      const code = val.split('|')[1];
      codeSelect.innerHTML = `<option value="${code}">${code}</option>`;
    } else {
      codeSelect.innerHTML = `<option value="">Code</option>`;
    }
  });

  // ---------- LOGIN ----------
  document.getElementById('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    hideAlert();
    
    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;
    
    const user = DB.findUserByEmail(email);
    if (!user || user.password !== password) {
      showAlert('Invalid email or password.');
      return;
    }
    
    DB.setSession({
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      is_admin: !!user.is_admin
    });
    
    window.location.href = user.is_admin ? 'admin.html' : 'dashboard.html';
  });

  // ---------- REGISTER & OTP ----------
  const regSubmitBtn = document.getElementById('regSubmitBtn');
  const otpField = document.getElementById('otpField');
  const regOtp = document.getElementById('regOtp');

  function generateOtp() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();

    const full_name = document.getElementById('regName').value.trim();
    const email     = document.getElementById('regEmail').value.trim().toLowerCase();
    const countryVal = document.getElementById('regCountry').value;
    const country    = countryVal ? countryVal.split('|')[0] : '';
    const countryCode = document.getElementById('regCountryCode').value;
    const rawPhone    = document.getElementById('regPhone').value.trim();
    const phone       = countryCode ? (countryCode + ' ' + rawPhone) : rawPhone;
    const password  = document.getElementById('regPassword').value;

    // STEP 1: SEND OTP
    if (!isOtpSent) {
      if (!full_name) return showAlert('Please enter your full name.');
      if (!email || !email.includes('@')) return showAlert('Please enter a valid email.');
      if (!country) return showAlert('Please select your country.');
      if (!rawPhone) return showAlert('Please enter your phone number.');
      if (!countryCode) return showAlert('Please select a country code.');
      if (password.length < 6) return showAlert('Password must be at least 6 characters.');
      if (DB.findUserByEmail(email)) return showAlert('This email is already registered.');

      regSubmitBtn.disabled = true;
      regSubmitBtn.textContent = 'Sending Code...';
      currentOtp = generateOtp();
      
      try {
        await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
          to_email: email,
          otp_code: currentOtp
        });
        isOtpSent = true;
        otpField.classList.remove('hidden');
        regSubmitBtn.textContent = 'Verify & Create Account';
        showAlert('Verification code sent to ' + email, 'success');
      } catch (error) {
        console.error('EmailJS Error:', error);
        showAlert('Failed to send email. Check your internet or EmailJS config.');
      } finally {
        regSubmitBtn.disabled = false;
      }
      return;
    }

    // STEP 2: VERIFY OTP & CREATE ACCOUNT
    const enteredOtp = regOtp.value.trim();
    if (enteredOtp !== currentOtp) {
      return showAlert('Invalid verification code. Please check your email.');
    }

    const res = DB.createUser({ full_name, email, country, phone, password });
    if (!res || !res.ok) return showAlert((res && res.error) || 'Could not create account.');

    DB.setSession({
      id: res.user.id,
      full_name: res.user.full_name,
      email: res.user.email,
      is_admin: false
    });
    
    showAlert('Account verified! Redirecting…', 'success');
    setTimeout(() => { window.location.href = 'dashboard.html'; }, 800);
  });

  // Resend Code Button
  document.getElementById('resendOtpBtn').addEventListener('click', async () => {
    if (!isOtpSent) return;
    const email = document.getElementById('regEmail').value.trim().toLowerCase();
    currentOtp = generateOtp();
    document.getElementById('resendOtpBtn').textContent = 'Sending...';
    
    try {
      await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
        to_email: email,
        otp_code: currentOtp
      });
      document.getElementById('resendOtpBtn').textContent = 'Code sent!';
      setTimeout(() => { document.getElementById('resendOtpBtn').textContent = 'Resend code'; }, 3000);
    } catch (e) {
      document.getElementById('resendOtpBtn').textContent = 'Failed. Try again.';
    }
  });
})();