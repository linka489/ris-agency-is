/* Авторизация: Вход / Гость */

(function () {
  var loginForm = document.getElementById('login-form');
  var captchaQuestion = document.getElementById('captcha-question');
  var captchaInput = document.getElementById('captcha-input');
  var captchaRefresh = document.getElementById('captcha-refresh');
  var formError = document.getElementById('form-error');
  var btnGuest = document.getElementById('btn-guest');

  var num1 = 0, num2 = 0, answer = 0;

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function normalizeLogin(v) {
    return String(v || '').trim().toLowerCase();
  }

  function findFixedAccount(login, password) {
    var l = normalizeLogin(login);
    var p = String(password || '');
    if (l === 'админ' && p === '111') return { role: 'admin', name: 'Админ' };
    if (l === 'менеджер' && p === '333') return { role: 'manager', name: 'Менеджер' };
    if (l === 'аналитик' && p === '222') return { role: 'analyst', name: 'Аналитик' };
    return null;
  }

  function newCaptcha() {
    num1 = randomInt(1, 15);
    num2 = randomInt(1, 15);
    answer = num1 + num2;
    captchaQuestion.textContent = 'Сколько будет ' + num1 + ' + ' + num2 + '?';
    if (captchaInput) captchaInput.value = '';
    if (formError) formError.textContent = '';
  }

  function doLogin(role, name) {
    var token = 'demo_' + Date.now();
    var user = { role: role || 'manager', name: name || 'Гость' };
    localStorage.setItem('ris_token', token);
    localStorage.setItem('ris_user', JSON.stringify(user));
    sessionStorage.setItem('ris_logged_in', '1');
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app-screen').style.display = 'flex';
    location.hash = '#/dashboard';
    if (typeof window.appRender === 'function') window.appRender();
  }

  if (captchaRefresh) captchaRefresh.addEventListener('click', newCaptcha);
  newCaptcha();

  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    formError.textContent = '';
    var ans = parseInt(captchaInput.value, 10);
    if (ans !== answer) {
      formError.textContent = 'Неверный ответ на проверку.';
      newCaptcha();
      return;
    }
    var email = document.getElementById('login-email').value.trim();
    var password = document.getElementById('login-password').value;
    var account = findFixedAccount(email, password);
    if (!account) {
      formError.textContent = 'Неверный логин или пароль.';
      return;
    }
    doLogin(account.role, account.name);
  });

  btnGuest.addEventListener('click', function () {
    doLogin('guest', 'Гость');
  });
})();
