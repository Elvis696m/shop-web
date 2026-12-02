(() => {
  'use strict';
  const TOKEN_KEY = 'shopWebAccessToken';
  const $ = id => document.getElementById(id);
  const screen = $('authScreen');
  const message = $('authMessage');
  const loginForm = $('loginForm');
  const registerForm = $('registerForm');
  if (!screen || !window.ShopWebCloud) return;

  function setMessage(text, success = false) {
    message.textContent = text;
    message.classList.toggle('success', success);
  }
  function setMode(mode) {
    const login = mode === 'login';
    loginForm.classList.toggle('hidden', !login);
    registerForm.classList.toggle('hidden', login);
    $('showLoginBtn').classList.toggle('active', login);
    $('showRegisterBtn').classList.toggle('active', !login);
    $('showLoginBtn').setAttribute('aria-selected', String(login));
    $('showRegisterBtn').setAttribute('aria-selected', String(!login));
    $('authTitle').textContent = login ? 'Welcome back' : 'Create your ShopWeb account';
    $('authLogoutBtn').classList.add('hidden');
    setMessage('');
  }
  function showApp() {
    document.body.classList.remove('auth-required');
    screen.classList.add('hidden');
  }
  function showAuth(text = '') {
    document.body.classList.add('auth-required');
    screen.classList.remove('hidden');
    $('authLogoutBtn').classList.toggle('hidden', !localStorage.getItem(TOKEN_KEY));
    if (text) setMessage(text);
  }
  function saveSession(payload) {
    if (!payload?.accessToken) throw new Error('The server did not return an access token.');
    localStorage.setItem(TOKEN_KEY, payload.accessToken);
    localStorage.setItem('shopWebSession', JSON.stringify({ user: payload.user, business: payload.business, subscription: payload.subscription }));
  }
  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('shopWebSession');
    showAuth('You have been signed out.');
    setMode('login');
  }
  async function submitAuth(form, endpoint, buildPayload) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Please wait…';
    setMessage('Connecting to ShopWeb…');
    try {
      const payload = await endpoint(buildPayload());
      saveSession(payload);
      if (payload.subscription?.status !== 'active') {
        showAuth('Your account was created, but its subscription is currently pending. Shop records remain locked until the subscription is activated. The payment-provider integration is not yet configured.');
        $('authLogoutBtn').classList.remove('hidden');
        return;
      }
      showApp();
      window.location.reload();
    } catch (error) {
      setMessage(error.message || 'Could not authenticate. Please try again.');
    } finally {
      button.disabled = false;
      button.textContent = form === loginForm ? 'Log in' : 'Create account';
    }
  }

  $('showLoginBtn').addEventListener('click', () => setMode('login'));
  $('showRegisterBtn').addEventListener('click', () => setMode('register'));
  loginForm.addEventListener('submit', event => {
    event.preventDefault();
    submitAuth(loginForm, window.ShopWebCloud.login, () => ({ email: $('loginEmail').value.trim(), password: $('loginPassword').value }));
  });
  registerForm.addEventListener('submit', event => {
    event.preventDefault();
    submitAuth(registerForm, window.ShopWebCloud.register, () => ({ fullName: $('registerName').value.trim(), businessName: $('registerBusiness').value.trim(), email: $('registerEmail').value.trim(), password: $('registerPassword').value }));
  });
  $('logoutBtn')?.addEventListener('click', clearSession);
  $('authLogoutBtn').addEventListener('click', clearSession);

  const token = window.ShopWebCloud.getToken();
  if (!token) {
    showAuth();
    setMode('login');
    return;
  }
  window.ShopWebCloud.me().then(profile => {
    if (profile?.subscription?.status !== 'active') {
      showAuth('Your ShopWeb subscription is not active yet. Contact the administrator to activate your account.');
      $('authLogoutBtn').classList.remove('hidden');
      return;
    }
    showApp();
  }).catch(error => {
    if (error.status === 401 || error.status === 422) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('shopWebSession');
      showAuth('Your session has expired. Please log in again.');
    } else {
      showAuth(error.message);
    }
    setMode('login');
  });
})();
