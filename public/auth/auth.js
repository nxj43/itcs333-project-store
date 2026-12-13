'use strict';

const loginForm = document.getElementById('login');
const registerForm = document.getElementById('register');
const account = document.getElementById('account');
const message = document.getElementById('message');
const card = document.getElementById('auth-card');

function showView(view) {
  loginForm.hidden = view !== loginForm;
  registerForm.hidden = view !== registerForm;
  account.hidden = view !== account;
  message.textContent = '';
}

function showLogin() {
  hideBanner();
  registerForm.reset();
  showView(loginForm);
  loginForm.elements.username.focus();
}

function showRegister() {
  hideBanner();
  loginForm.reset();
  showView(registerForm);
  registerForm.elements.username.focus();
}

async function requestAuth(path, options) {
  hideBanner();
  card.disabled = true;
  try {
    const response = await apiFetch(path, options);
    if (!response) return null;
    const data = await response.json();
    return { status: response.status, data };
  } catch {
    showBanner('Could not read the server response. Please try again.');
    return null;
  } finally {
    message.textContent = '';
    card.disabled = false;
  }
}

function postCredentials(form) {
  const username = form.elements.username.value.trim();
  const password = form.elements.password.value;
  if (!username) {
    message.textContent = '';
    showBanner('Enter a username.');
    form.elements.username.focus();
    return null;
  }
  return requestAuth(form.action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
}

function showAccount(user) {
  if (!user || typeof user.username !== 'string' || (user.is_admin !== 0 && user.is_admin !== 1)) {
    showBanner('Could not read your account details. Please try again.');
    return;
  }
  document.getElementById('account-name').textContent = user.username;
  document.getElementById('account-role').textContent = user.is_admin === 1
    ? 'Administrator account' : 'Student account';
  showView(account);
}

async function checkSession() {
  const result = await requestAuth('/api/auth/me');
  showView(loginForm);
  if (!result || result.status === 401) return;
  if (result.status === 200) {
    showAccount(result.data);
  } else {
    showBanner('Could not check your session. Please try again.');
  }
}

async function logIn(event) {
  event.preventDefault();
  const result = await postCredentials(loginForm);
  if (!result) return;
  if (result.status === 200) {
    showAccount(result.data);
    loginForm.reset();
  } else if (result.status === 401) {
    showBanner('Incorrect username or password.');
  } else {
    showBanner('Could not log in. Please try again.');
  }
}

async function register(event) {
  event.preventDefault();
  if (registerForm.elements.password.value !== registerForm.elements.confirmation.value) {
    showBanner('The passwords do not match.');
    return;
  }
  const result = await postCredentials(registerForm);
  if (!result) return;
  if (result.status === 201) {
    loginForm.elements.username.value = registerForm.elements.username.value.trim();
    showLogin();
    message.textContent = 'Account created. Log in to continue.';
    loginForm.elements.password.focus();
  } else if (result.status === 409) {
    showBanner('That username is already taken.');
  } else if (result.status === 422) {
    showBanner('Enter a username of up to 50 characters and a password of up to 72 bytes without null characters.');
  } else {
    showBanner('Could not create your account. Please try again.');
  }
}

async function logOut() {
  const result = await requestAuth('/api/auth/logout', { method: 'POST' });
  if (!result) return;
  if (result.status === 200 && result.data && result.data.ok === true) {
    showLogin();
    message.textContent = 'You are logged out.';
  } else {
    showBanner('Could not log out. Please try again.');
  }
}

document.getElementById('show-register').addEventListener('click', showRegister);
document.getElementById('show-login').addEventListener('click', showLogin);
document.getElementById('logout').addEventListener('click', logOut);
loginForm.addEventListener('submit', logIn);
registerForm.addEventListener('submit', register);
checkSession();
