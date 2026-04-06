/* ИС рекламной компании — приложение */
(function () {
  var main = document.getElementById('main-content');
  var appScreen = document.getElementById('app-screen');
  var loginScreen = document.getElementById('login-screen');

  /** База API: при открытии не с того порта (Live Server и т.п.) бэкенд всё равно на :3000 */
  var API = (function () {
    if (typeof window === 'undefined') return '/api';
    if (window.location.protocol === 'file:') return 'http://localhost:3000/api';
    var p = window.location.port;
    if (p && p !== '3000') return 'http://localhost:3000/api';
    return '/api';
  })();
  var db = {
    users: [],
    clients: [],
    employees: [],
    channels: [],
    campaigns: [],
    expenses: [],
    creatives: [],
    kpis: [],
    reports: [],
    tasks: [],
    comments: [],
    notifications: []
  };
  var apiOnline = true;
  var localSeeded = false;
  var monitorHealth = {};
  var monitorLogs = [];

  function getPage() {
    return (location.hash || '#/dashboard').replace('#/', '').split('/')[0] || 'dashboard';
  }

  function request(url, options) {
    return fetch(API + url, Object.assign({
      headers: { 'Content-Type': 'application/json' }
    }, options || {})).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (err) {
          throw new Error(err.error || ('HTTP ' + res.status));
        });
      }
      return res.json().catch(function () { return null; });
    });
  }

  function parseNumberInput(value) {
    var s = String(value == null ? '' : value).trim();
    if (!s) return 0;
    // allow: "10 000", "10 000", "10,5", "10.5"
    s = s
      .replace(/[\s\u00A0\u202F]/g, '')
      .replace(/,/g, '.')
      .replace(/[^0-9.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function getCurrentUser() {
    var user = {};
    try { user = JSON.parse(localStorage.getItem('ris_user') || '{}'); } catch (e) {}
    if (!user.role) user.role = 'guest';
    return user;
  }

  function getCurrentUserId() {
    var role = getCurrentUser().role;
    if (role === 'admin') return 1;
    if (role === 'manager') return 2;
    if (role === 'analyst') return 3;
    return null;
  }

  function canEditData() {
    var role = getCurrentUser().role;
    return role === 'admin' || role === 'manager';
  }

  function canAccessPage(page) {
    var role = getCurrentUser().role;
    var matrix = {
      admin: ['dashboard', 'users', 'campaigns', 'clients', 'employees', 'channels', 'expenses', 'creatives', 'kpis', 'tasks', 'comments', 'notifications', 'analytics', 'reports', 'import', 'monitor', 'docs', 'profile'],
      manager: ['dashboard', 'campaigns', 'clients', 'employees', 'channels', 'expenses', 'creatives', 'kpis', 'tasks', 'comments', 'notifications', 'analytics', 'reports', 'import', 'monitor', 'docs', 'profile'],
      analyst: ['dashboard', 'campaigns', 'clients', 'channels', 'creatives', 'kpis', 'analytics', 'reports', 'comments', 'monitor', 'docs', 'profile'],
      guest: ['dashboard', 'analytics', 'creatives', 'reports', 'docs', 'profile']
    };
    var allowed = matrix[role] || matrix.guest;
    return allowed.indexOf(page) >= 0;
  }

  function saveLocalSnapshot() {
    Object.keys(db).forEach(function (key) {
      localStorage.setItem('ris_' + key, JSON.stringify(db[key] || []));
    });
  }

  function loadLocalSnapshot() {
    Object.keys(db).forEach(function (key) {
      try { db[key] = JSON.parse(localStorage.getItem('ris_' + key) || '[]'); } catch (e) { db[key] = []; }
    });
  }

  function hasAnyData() {
    return (db.clients && db.clients.length) || (db.campaigns && db.campaigns.length) || (db.channels && db.channels.length);
  }

  function seedLocalDemoData() {
    db.users = [
      { id: 1, name: 'Администратор', email: 'admin@ris.local', role: 'admin' },
      { id: 2, name: 'Менеджер', email: 'manager@ris.local', role: 'manager' },
      { id: 3, name: 'Аналитик', email: 'analyst@ris.local', role: 'analyst' }
    ];
    db.clients = [
      { id: 1, name: 'ООО Ромашка', email: 'info@romashka.ru', phone: '+7 900 000-00-01', budget: 150000 },
      { id: 2, name: 'ТехноМир', email: 'info@technomir.ru', phone: '+7 900 000-00-02', budget: 280000 }
    ];
    db.employees = [
      { id: 1, fio: 'Петрова А.С.', position: 'Менеджер', email: 'petrova@ris.local' },
      { id: 2, fio: 'Иванов И.И.', position: 'Аналитик', email: 'ivanov@ris.local' }
    ];
    db.channels = [
      { id: 1, name: 'Яндекс.Директ', type: 'context' },
      { id: 2, name: 'Google Ads', type: 'context' },
      { id: 3, name: 'VK Реклама', type: 'social' },
      { id: 4, name: 'MyTarget', type: 'social' }
    ];
    db.campaigns = [
      { id: 1, client_id: 1, channel_id: 1, name: 'Весенняя акция', budget: 80000, spent: 34000, status: 'active' },
      { id: 2, client_id: 2, channel_id: 3, name: 'Запуск продукта', budget: 120000, spent: 51000, status: 'active' }
    ];
    db.expenses = [
      { id: 1, client_id: 1, category: 'Реклама', amount: 12000, date: '2026-03-20' },
      { id: 2, client_id: 2, category: 'Продакшн', amount: 18000, date: '2026-03-22' }
    ];
    db.creatives = [
      { id: 1, campaign_id: 1, type: 'Баннер', format: 'svg', file_url: '/assets/banner1.svg' },
      { id: 2, campaign_id: 2, type: 'Баннер', format: 'svg', file_url: '/assets/banner2.svg' }
    ];
    db.kpis = [
      { id: 1, campaign_id: 1, ctr: 2.4, cpc: 22, roi: 145 },
      { id: 2, campaign_id: 2, ctr: 1.8, cpc: 29, roi: 112 }
    ];
    db.reports = [
      { id: 1, campaign_id: 1, period: '2026-03', roi: 145, pdf_url: '/reports/report.html' },
      { id: 2, campaign_id: 2, period: '2026-03', roi: 112, pdf_url: '/reports/report.html' }
    ];
    db.tasks = [
      { id: 1, campaign_id: 1, title: 'Подготовить A/B тест', status: 'open', assignee_id: 1 },
      { id: 2, campaign_id: 2, title: 'Обновить UTM метки', status: 'in_progress', assignee_id: 2 }
    ];
    db.comments = [
      { id: 1, entity: 'campaign', entity_id: 1, text: 'Нужно повысить CTR', author: 'Петрова А.С.' }
    ];
    db.notifications = [
      { id: 1, user_id: 2, text: 'Импорт Яндекс завершен', read: false, date: '2026-03-23' },
      { id: 2, user_id: 1, text: 'Создан новый отчет', read: true, date: '2026-03-22' }
    ];
    localSeeded = true;
    saveLocalSnapshot();
  }

  function loadAllData() {
    var t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    var entities = Object.keys(db);
    return Promise.all(entities.map(function (entity) {
      return request('/' + entity).then(function (rows) {
        db[entity] = rows || [];
      });
    })).then(function () {
      apiOnline = true;
      if (!hasAnyData()) {
        return request('/reset', { method: 'POST' }).then(function () {
          return Promise.all(entities.map(function (entity) {
            return request('/' + entity).then(function (rows) {
              db[entity] = rows || [];
            });
          }));
        }).catch(function () {
          // ignore reset error and keep empty state if backend rejected reset
        });
      }
    }).then(function () {
      saveLocalSnapshot();
      if (apiOnline) {
        var ms = Math.round(
          (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0
        );
        return request('/logs', {
          method: 'POST',
          body: JSON.stringify({
            level: 'info',
            source: 'client',
            message: 'Загрузка данных (REST API, все сущности)',
            duration_ms: ms,
            meta: JSON.stringify({ entity_tables: entities.length })
          })
        }).catch(function () {});
      }
      return Promise.resolve();
    }).catch(function () {
      apiOnline = false;
      loadLocalSnapshot();
      if (!hasAnyData()) seedLocalDemoData();
    });
  }

  function navActive() {
    var page = getPage();
    var user = getCurrentUser();
    document.querySelectorAll('.nav-link').forEach(function (link) {
      var allowed = canAccessPage(link.dataset.page);
      link.style.display = allowed ? 'block' : 'none';
      link.classList.toggle('active', link.dataset.page === page);
    });
    document.getElementById('user-name').textContent = (user.name || 'Гость') + ' (' + ruRole(user.role) + ')';
  }

  function idName(list, id, field) {
    var item = list.find(function (x) { return x.id === id; });
    return item ? item[field || 'name'] : '-';
  }

  function ruRole(role) {
    var m = { admin: 'Администратор', manager: 'Менеджер', analyst: 'Аналитик', guest: 'Гость' };
    return m[role] || role;
  }

  function ruCampaignStatus(s) {
    var m = { active: 'Активна', draft: 'Черновик', paused: 'На паузе', completed: 'Завершена' };
    return m[s] || s;
  }

  function ruTaskStatus(s) {
    var m = { open: 'Открыта', in_progress: 'В работе', done: 'Выполнена' };
    return m[s] || s;
  }

  function ruChannelType(t) {
    var m = { context: 'Контекст', social: 'Соцсети' };
    return m[t] || t;
  }

  function ruEntityLabel(entity) {
    var m = { campaign: 'Кампания', task: 'Задача', user: 'Пользователь', client: 'Клиент' };
    return m[entity] || entity;
  }

  function ruLogLevel(level) {
    var m = { info: 'инфо', warn: 'предупреждение', error: 'ошибка', debug: 'отладка' };
    return m[String(level).toLowerCase()] || level;
  }

  function normalizeCreativeUrl(url) {
    if (!url) return '';
    if (url === '/assets/banner1.jpg') return '/assets/banner1.svg';
    if (url === '/assets/video1.mp4') return '/assets/banner2.svg';
    return url;
  }

  function normalizeReportUrl(url) {
    if (!url) return '';
    if (url === '/reports/report-1.pdf') return '/reports/report-1.html';
    if (url === '/reports/report-1.html') return '/reports/report.html?campaign_id=0';
    return url;
  }

  function nextLocalId(entity) {
    var arr = db[entity] || [];
    var max = 0;
    arr.forEach(function (x) {
      if (x.id > max) max = x.id;
    });
    return max + 1;
  }

  function createLocal(entity, payload) {
    var row = Object.assign({ id: nextLocalId(entity) }, payload);
    if (entity === 'notifications' && row.read === undefined) row.read = false;
    db[entity].unshift(row);
    saveLocalSnapshot();
    return row;
  }

  function updateLocal(entity, id, patch) {
    var item = (db[entity] || []).find(function (x) { return x.id === id; });
    if (!item) return null;
    Object.keys(patch).forEach(function (k) { item[k] = patch[k]; });
    saveLocalSnapshot();
    return item;
  }

  function deleteLocal(entity, id) {
    db[entity] = (db[entity] || []).filter(function (x) { return x.id !== id; });
    saveLocalSnapshot();
  }

  function renderTable(headers, rows) {
    return '<table class="data-table"><thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="' + headers.length + '" class="empty">Нет данных</td></tr>') + '</tbody></table>';
  }

  function emptyHint(entityLabel) {
    if (!canEditData()) {
      return '<p class="empty">Раздел "' + entityLabel + '" пуст. Для заполнения войдите как менеджер или администратор.</p>';
    }
    return '<p class="empty">Раздел "' + entityLabel + '" пуст. Нажмите "Добавить", чтобы создать первую запись.</p>';
  }

  function renderDashboard() {
    var user = {};
    try { user = JSON.parse(localStorage.getItem('ris_user') || '{}'); } catch (e) {}
    var role = user.role || 'guest';
    var unread = db.notifications.filter(function (n) { return !n.read; }).length;
    var totalBudget = db.clients.reduce(function (s, c) { return s + (c.budget || 0); }, 0);
    var totalSpent = db.expenses.reduce(function (s, x) { return s + (x.amount || 0); }, 0);
    var recentTasks = db.tasks.slice(0, 4).map(function (t) {
      return '<div class="mini-item"><div class="mini-item-title">' + t.title + '</div><div class="mini-item-meta">' + idName(db.campaigns, t.campaign_id) + ' · ' + ruTaskStatus(t.status) + '</div></div>';
    }).join('');
    var recentNotifs = db.notifications.slice(0, 4).map(function (n) {
      return '<div class="mini-item"><div class="mini-item-title">' + n.text + '</div><div class="mini-item-meta">' + (n.read ? 'Прочитано' : 'Новое') + ' · ' + n.date + '</div></div>';
    }).join('');
    var roleCards =
      '<div class="role-cards">' +
      '<div class="role-card' + (role === 'admin' ? ' active' : '') + '"><h4>Администратор</h4><p>Полный доступ ко всем данным и настройкам.</p></div>' +
      '<div class="role-card' + (role === 'manager' ? ' active' : '') + '"><h4>Менеджер</h4><p>Работа с кампаниями, клиентами, расходами и отчетами.</p></div>' +
      '<div class="role-card' + (role === 'analyst' ? ' active' : '') + '"><h4>Аналитик</h4><p>Просмотр кампаний, аналитики и формирование выводов.</p></div>' +
      '<div class="role-card' + (role === 'guest' ? ' active' : '') + '"><h4>Гость</h4><p>Только базовый просмотр дашборда и отчетов.</p></div>' +
      '</div>';

    return '<h1>Дашборд</h1>' +
      '<section class="hero-panel">' +
      '<div><h2>Привет, ' + (user.name || 'Пользователь') + '</h2><p>Роль: ' + ruRole(user.role || 'guest') + '. Здесь вся оперативная информация по рекламной системе.</p></div>' +
      '<div><span class="mini-status ' + (apiOnline ? 'online' : 'offline') + '">' + (apiOnline ? 'Сервер в сети' : 'Локальный режим') + '</span>' + (canEditData() ? ' <button class="btn btn-secondary btn-sm" data-action="reset-demo">Восстановить демо</button>' : '') + '</div>' +
      '</section>' +
      '<div class="cards">' +
      '<div class="card"><div class="card-label">Пользователи</div><div class="card-value">' + db.users.length + '</div></div>' +
      '<div class="card"><div class="card-label">Клиенты</div><div class="card-value">' + db.clients.length + '</div></div>' +
      '<div class="card"><div class="card-label">Кампании</div><div class="card-value">' + db.campaigns.length + '</div></div>' +
      '<div class="card"><div class="card-label">Задачи</div><div class="card-value">' + db.tasks.length + '</div></div>' +
      '<div class="card"><div class="card-label">Бюджет (клиенты)</div><div class="card-value">' + totalBudget.toLocaleString() + ' ₽</div></div>' +
      '<div class="card"><div class="card-label">Расход (операции)</div><div class="card-value">' + totalSpent.toLocaleString() + ' ₽</div></div>' +
      '<div class="card"><div class="card-label">Непрочитанные уведомления</div><div class="card-value">' + unread + '</div></div>' +
      '</div>' +
      '<div class="dashboard-grid">' +
      '<section class="dashboard-block"><h3>Последние задачи</h3>' + (recentTasks || '<p class="empty">Задач пока нет</p>') + '</section>' +
      '<section class="dashboard-block"><h3>Последние уведомления</h3>' + (recentNotifs || '<p class="empty">Уведомлений пока нет</p>') + '</section>' +
      '</div>' +
      '<section class="dashboard-block role-guide"><h3>Чем отличаются роли</h3>' + roleCards + '</section>';
  }

  function renderUsers() {
    var rows = db.users.map(function (u) {
      return '<tr><td>' + u.id + '</td><td>' + u.name + '</td><td>' + u.email + '</td><td>' + ruRole(u.role) + '</td><td><button class="btn btn-sm btn-danger" data-action="del-user" data-id="' + u.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Пользователи</h1><button class="btn btn-primary" data-action="add-user">+ Добавить</button></div>' + (rows ? '' : emptyHint('Пользователи')) + renderTable(['ID', 'Имя', 'Email', 'Роль', ''], rows);
  }

  function renderClients() {
    var rows = db.clients.map(function (c) {
      return '<tr><td>' + c.id + '</td><td>' + c.name + '</td><td>' + c.email + '</td><td>' + (c.phone || '-') + '</td><td>' + (c.budget || 0).toLocaleString() + '</td><td><button class="btn btn-sm btn-danger" data-action="del-client" data-id="' + c.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Клиенты</h1><button class="btn btn-primary" data-action="add-client">+ Добавить</button></div>' + (rows ? '' : emptyHint('Клиенты')) + renderTable(['ID', 'Название', 'Email', 'Телефон', 'Бюджет', ''], rows);
  }

  function renderEmployees() {
    var profileByEmail = {
      'petrova@ris.local': {
        exp: 'Опыт: 4 года в digital-проектах.',
        tasks: 'Задачи: брифинг клиентов, план кампаний, контроль дедлайнов.',
        companies: 'Работает с: ООО Ромашка, ТехноМир.',
        photo: '/assets/employee-petrova.svg'
      },
      'ivanov@ris.local': {
        exp: 'Опыт: 3 года в performance-аналитике.',
        tasks: 'Задачи: расчет KPI, мониторинг CTR/CPC/ROI, отчеты.',
        companies: 'Работает с: ТехноМир, внутренние отчеты агентства.',
        photo: '/assets/employee-ivanov.svg'
      }
    };
    var rows = db.employees.map(function (e) {
      var p = profileByEmail[e.email] || { photo: '/assets/employee-default.svg' };
      return '<tr><td>' + e.id + '</td><td><img src="' + p.photo + '" alt="' + e.fio + '" style="width:42px;height:42px;border-radius:50%"></td><td>' + e.fio + '</td><td>' + e.position + '</td><td>' + e.email + '</td><td><button class="btn btn-sm btn-danger" data-action="del-employee" data-id="' + e.id + '">Удалить</button></td></tr>';
    }).join('');
    var cards = db.employees.map(function (e) {
      var p = profileByEmail[e.email] || {
        exp: 'Опыт: 1-2 года в рекламных проектах.',
        tasks: 'Задачи: сопровождение кампаний и обновление данных.',
        companies: 'Работает с: внутренние задачи агентства.',
        photo: '/assets/employee-default.svg'
      };
      return '<div class="quick-card">' +
        '<img src="' + p.photo + '" alt="' + e.fio + '" style="width:64px;height:64px;border-radius:50%;margin-bottom:0.5rem">' +
        '<div class="quick-card-value" style="font-size:0.92rem">' + e.fio + '</div>' +
        '<div class="quick-card-label" style="margin-bottom:0.35rem">' + (e.position || '') + '</div>' +
        '<div class="mini-item-meta">' + p.exp + '</div>' +
        '<div class="mini-item-meta">' + p.tasks + '</div>' +
        '<div class="mini-item-meta">' + p.companies + '</div>' +
      '</div>';
    }).join('');
    return '<div class="page-header"><h1>Сотрудники</h1><button class="btn btn-primary" data-action="add-employee">+ Добавить</button></div>' + (cards ? '<div class="quick-grid">' + cards + '</div>' : '') + (rows ? '' : emptyHint('Сотрудники')) + renderTable(['ID', 'Фото', 'ФИО', 'Должность', 'Email', ''], rows);
  }

  function renderChannels() {
    var rows = db.channels.map(function (c) {
      return '<tr><td>' + c.id + '</td><td>' + c.name + '</td><td>' + ruChannelType(c.type) + '</td><td><button class="btn btn-sm btn-danger" data-action="del-channel" data-id="' + c.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Каналы</h1><button class="btn btn-primary" data-action="add-channel">+ Добавить</button></div>' + (rows ? '' : emptyHint('Каналы')) + renderTable(['ID', 'Канал', 'Тип', ''], rows);
  }

  function renderCampaigns() {
    var rows = db.campaigns.map(function (c) {
      return '<tr><td>' + c.id + '</td><td>' + idName(db.clients, c.client_id) + '</td><td>' + idName(db.channels, c.channel_id) + '</td><td>' + c.name + '</td><td>' + (c.budget || 0).toLocaleString() + '</td><td>' + (c.spent || 0).toLocaleString() + '</td><td>' + ruCampaignStatus(c.status) + '</td><td><button class="btn btn-sm btn-danger" data-action="del-campaign" data-id="' + c.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Кампании</h1><button class="btn btn-primary" data-action="add-campaign">+ Добавить</button></div>' + (rows ? '' : emptyHint('Кампании')) + renderTable(['ID', 'Клиент', 'Канал', 'Название', 'Бюджет', 'Расход', 'Статус', ''], rows);
  }

  function renderExpenses() {
    var rows = db.expenses.map(function (x) {
      return '<tr><td>' + x.id + '</td><td>' + idName(db.clients, x.client_id) + '</td><td>' + x.category + '</td><td>' + (x.amount || 0).toLocaleString() + '</td><td>' + x.date + '</td><td><button class="btn btn-sm btn-secondary" data-action="edit-expense" data-id="' + x.id + '">Изменить</button> <button class="btn btn-sm btn-danger" data-action="del-expense" data-id="' + x.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Расходы</h1><button class="btn btn-primary" data-action="add-expense">+ Добавить</button></div>' + (rows ? '' : emptyHint('Расходы')) + renderTable(['ID', 'Клиент', 'Категория', 'Сумма', 'Дата', ''], rows);
  }

  function renderCreatives() {
    var rows = db.creatives.map(function (x) {
      var url = normalizeCreativeUrl(x.file_url);
      var preview = (url || '').match(/\.(png|jpg|jpeg|gif|webp|svg)$/i)
        ? '<img src="' + url + '" alt="' + x.type + '" style="width:120px;border-radius:8px">'
        : '<a href="' + url + '" target="_blank" rel="noopener">Открыть</a>';
      return '<tr><td>' + x.id + '</td><td>' + idName(db.campaigns, x.campaign_id) + '</td><td>' + x.type + '</td><td>' + x.format + '</td><td>' + preview + '</td><td><button class="btn btn-sm btn-danger" data-action="del-creative" data-id="' + x.id + '">Удалить</button></td></tr>';
    }).join('');
    var preview = db.creatives.slice(0, 3).map(function (x) {
      var url = normalizeCreativeUrl(x.file_url);
      if ((url || '').match(/\.(png|jpg|jpeg|gif|webp|svg)$/i)) {
        return '<div class="quick-card"><div class="quick-card-label">' + x.type + '</div><img src="' + url + '" alt="' + x.type + '" style="max-width:100%;border-radius:8px;margin-top:0.4rem"></div>';
      }
      return '<div class="quick-card"><div class="quick-card-label">' + x.type + '</div><div class="quick-card-value" style="font-size:0.85rem"><a href="' + url + '" target="_blank" rel="noopener">Открыть файл</a></div></div>';
    }).join('');
    return '<div class="page-header"><h1>Креативы</h1><button class="btn btn-primary" data-action="add-creative">+ Добавить</button></div>' + (preview ? '<div class="quick-grid">' + preview + '</div>' : '') + (rows ? '' : emptyHint('Креативы')) + renderTable(['ID', 'Кампания', 'Тип', 'Формат', 'Превью', ''], rows);
  }

  function renderKpis() {
    var rows = db.kpis.map(function (x) {
      return '<tr><td>' + x.id + '</td><td>' + idName(db.campaigns, x.campaign_id) + '</td><td>' + x.ctr + '%</td><td>' + x.cpc + '</td><td>' + x.roi + '%</td><td><button class="btn btn-sm btn-danger" data-action="del-kpi" data-id="' + x.id + '">Удалить</button></td></tr>';
    }).join('');
    var formula = '<div class="dashboard-block"><h3>Как считаются KPI</h3><p class="muted">CTR = (Клики / Показы) * 100%</p><p class="muted">CPC = Расход / Клики</p><p class="muted">ROI = ((Доход - Расход) / Расход) * 100%</p></div>';
    return '<div class="page-header"><h1>KPI</h1><button class="btn btn-primary" data-action="add-kpi">+ Добавить</button></div>' + formula + (rows ? '' : emptyHint('KPI')) + renderTable(['ID', 'Кампания', 'CTR', 'CPC', 'ROI', ''], rows);
  }

  function renderReports() {
    var rows = db.reports.map(function (x) {
      var campaign = db.campaigns.find(function (c) { return c.id === x.campaign_id; });
      var clientTitle = campaign ? idName(db.clients, campaign.client_id) : '-';
      var url = '/reports/report.html?campaign_id=' + encodeURIComponent(x.campaign_id);
      return '<tr><td>' + x.id + '</td><td>' + clientTitle + '</td><td>' + x.period + '</td><td>' + x.roi + '%</td><td><a href="' + url + '" target="_blank" rel="noopener">' + url + '</a></td><td><button class="btn btn-sm btn-danger" data-action="del-report" data-id="' + x.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Отчёты</h1><button class="btn btn-primary" data-action="add-report">+ Добавить</button></div>' + (rows ? '' : emptyHint('Отчёты')) + renderTable(['ID', 'Клиент', 'Период', 'ROI', 'Ссылка на отчёт', ''], rows);
  }

  function renderTasks() {
    var rows = db.tasks.map(function (x) {
      return '<tr><td>' + x.id + '</td><td>' + idName(db.campaigns, x.campaign_id) + '</td><td><b>' + x.title + '</b></td><td>' + ruTaskStatus(x.status) + '</td><td>' + idName(db.employees, x.assignee_id, 'fio') + '</td><td><button class="btn btn-sm btn-danger" data-action="del-task" data-id="' + x.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Задачи</h1><button class="btn btn-primary" data-action="add-task">+ Добавить</button></div>' + (rows ? '' : emptyHint('Задачи')) + renderTable(['ID', 'Кампания', 'Задача', 'Статус', 'Исполнитель', ''], rows);
  }

  function renderComments() {
    var rows = db.comments.map(function (x) {
      return '<tr><td>' + x.id + '</td><td>' + ruEntityLabel(x.entity) + ' №' + x.entity_id + '</td><td>' + x.text + '</td><td>' + x.author + '</td><td><button class="btn btn-sm btn-danger" data-action="del-comment" data-id="' + x.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Комментарии</h1><button class="btn btn-primary" data-action="add-comment">+ Добавить</button></div>' + (rows ? '' : emptyHint('Комментарии')) + renderTable(['ID', 'Объект', 'Комментарий', 'Автор', ''], rows);
  }

  function renderNotifications() {
    var role = getCurrentUser().role;
    var myId = getCurrentUserId();
    var list = role === 'admin' ? db.notifications : db.notifications.filter(function (n) { return myId != null && n.user_id === myId; });
    var rows = list.map(function (x) {
      return '<tr><td>' + x.id + '</td><td>' + idName(db.users, x.user_id) + '</td><td>' + x.text + '</td><td>' + (x.read ? 'Да' : 'Нет') + '</td><td>' + x.date + '</td><td><button class="btn btn-sm btn-secondary" data-action="toggle-notification" data-id="' + x.id + '">Переключить</button> <button class="btn btn-sm btn-danger" data-action="del-notification" data-id="' + x.id + '">Удалить</button></td></tr>';
    }).join('');
    return '<div class="page-header"><h1>Уведомления</h1><button class="btn btn-primary" data-action="add-notification">+ Добавить</button></div>' + (rows ? '' : emptyHint('Уведомления')) + renderTable(['ID', 'Получатель', 'Текст', 'Прочитано', 'Дата', ''], rows);
  }

  function renderAnalytics() {
    var byChannel = db.channels.map(function (ch) {
      var list = db.campaigns.filter(function (c) { return c.channel_id === ch.id; });
      var spent = list.reduce(function (s, c) { return s + (c.spent || 0); }, 0);
      var budget = list.reduce(function (s, c) { return s + (c.budget || 0); }, 0);
      return { name: ch.name, spent: spent, budget: budget };
    }).filter(function (x) { return x.spent > 0 || x.budget > 0; });

    var maxSpent = Math.max.apply(null, byChannel.map(function (x) { return x.spent; }).concat([1]));
    var bars = byChannel.map(function (x) {
      var h = x.spent > 0 ? Math.max(10, Math.round((x.spent / maxSpent) * 100)) : 0;
      return '<div class="chart-bar-wrap"><div class="chart-bar" style="height:' + h + '%"></div><span>' + x.name + '</span></div>';
    }).join('');

    var roiByCampaign = db.campaigns.map(function (c) {
      var k = db.kpis.find(function (x) { return x.campaign_id === c.id; });
      return {
        id: c.id,
        name: c.name,
        spent: c.spent || 0,
        budget: c.budget || 0,
        roi: k ? (k.roi || 0) : 0,
        ctr: k ? (k.ctr || 0) : 0,
        cpc: k ? (k.cpc || 0) : 0
      };
    });

    // Генерация учебного временного ряда за 7 дней из текущих данных
    var baseSpent = db.campaigns.reduce(function (s, c) { return s + (c.spent || 0); }, 0);
    var avgRoi = roiByCampaign.length ? Math.round(roiByCampaign.reduce(function (s, x) { return s + (x.roi || 0); }, 0) / roiByCampaign.length) : 0;
    var trend = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      var day = d.toISOString().slice(5, 10);
      var factor = 0.72 + (6 - i) * 0.06;
      trend.push({
        day: day,
        spent: Math.round(baseSpent * factor / 7),
        roi: Math.max(20, Math.round(avgRoi * (0.9 + (6 - i) * 0.02)))
      });
    }

    var maxTrendSpent = Math.max.apply(null, trend.map(function (t) { return t.spent; }).concat([1]));
    var maxTrendRoi = Math.max.apply(null, trend.map(function (t) { return t.roi; }).concat([1]));
    var trendRows = trend.map(function (t) {
      return '<tr><td>' + t.day + '</td><td>' + t.spent.toLocaleString() + ' ₽</td><td>' + t.roi + '%</td></tr>';
    }).join('');

    var spentBars = trend.map(function (t) {
      var h = t.spent > 0 ? Math.max(10, Math.round((t.spent / maxTrendSpent) * 100)) : 0;
      return '<div class="chart-bar-wrap"><div class="chart-bar" style="height:' + h + '%"></div><span>' + t.day + '</span></div>';
    }).join('');
    var roiBars = trend.map(function (t) {
      var h = t.roi > 0 ? Math.max(10, Math.round((t.roi / maxTrendRoi) * 100)) : 0;
      return '<div class="chart-bar-wrap"><div class="chart-bar roi-bar" style="height:' + h + '%"></div><span>' + t.day + '</span></div>';
    }).join('');

    var kpiRows = roiByCampaign.map(function (x) {
      return '<tr><td>' + x.id + '</td><td>' + x.name + '</td><td>' + x.spent.toLocaleString() + ' ₽</td><td>' + x.roi + '%</td><td>' + x.ctr + '%</td><td>' + x.cpc + '</td></tr>';
    }).join('');

    return '<h1>Аналитика</h1>' +
      '<div class="cards">' +
      '<div class="card"><div class="card-label">Кампаний в анализе</div><div class="card-value">' + roiByCampaign.length + '</div></div>' +
      '<div class="card"><div class="card-label">Общий расход</div><div class="card-value">' + baseSpent.toLocaleString() + ' ₽</div></div>' +
      '<div class="card"><div class="card-label">Средний ROI</div><div class="card-value">' + avgRoi + '%</div></div>' +
      '<div class="card"><div class="card-label">Каналов с данными</div><div class="card-value">' + byChannel.length + '</div></div>' +
      '</div>' +
      '<h3 class="section-title">1) Расход по каналам</h3><div class="chart">' + (bars || '<p class="empty">Нет данных</p>') + '</div>' +
      '<h3 class="section-title">2) Динамика расходов (7 дней)</h3><div class="chart">' + spentBars + '</div>' +
      '<h3 class="section-title">3) Динамика ROI (7 дней)</h3><div class="chart">' + roiBars + '</div>' +
      '<h3 class="section-title">4) Сводная таблица KPI по кампаниям</h3>' +
      renderTable(['ID', 'Кампания', 'Расход', 'ROI', 'CTR', 'CPC'], kpiRows) +
      '<h3 class="section-title">5) Таблица тренда</h3>' +
      renderTable(['Дата', 'Расход', 'ROI'], trendRows);
  }

  function renderImport() {
    return '<div class="page-header"><h1>Импорт данных</h1></div>' +
      '<div class="dashboard-block"><h3>Загрузка файла</h3>' +
      '<div class="import-file-row">' +
      '<input type="file" id="import-file-input" class="import-file-input" accept=".csv,.json,text/csv,application/json">' +
      '<label for="import-file-input" class="btn btn-secondary import-file-btn">Выбрать файл</label>' +
      '<span id="import-file-status" class="import-file-status">Файл не выбран</span>' +
      '</div>' +
      '<div style="margin-top:0.75rem"><button type="button" class="btn btn-primary" data-action="run-file-import" id="btn-run-import">Импортировать в базу</button></div>' +
      '<div style="margin-top:1rem"><h4>Предпросмотр</h4><pre id="import-preview" class="import-preview"></pre></div>' +
      '</div>' +
      '<div class="dashboard-block"><h3>Последние уведомления</h3>' +
      (db.notifications.slice(0, 6).map(function (n) { return '<div class="mini-item"><div class="mini-item-title">' + n.text + '</div><div class="mini-item-meta">' + n.date + '</div></div>'; }).join('') || '<p class="empty">Пока нет событий импорта</p>') +
      '</div>';
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderMonitor() {
    var uptimeHours = Math.max(1, Math.floor((Date.now() - performance.timeOrigin) / 3600000));
    var avgBudget = db.campaigns.length ? Math.round(db.campaigns.reduce(function (s, c) { return s + (c.budget || 0); }, 0) / db.campaigns.length) : 0;
    var dbOk = apiOnline && monitorHealth.db_ok !== false;
    var logTable = (monitorLogs || []).map(function (x) {
      return '<tr><td>' + escHtml(x.created_at) + '</td><td>' + escHtml(ruLogLevel(x.level)) + '</td><td>' + escHtml(x.source) + '</td><td>' + escHtml(x.message) + '</td><td>' + (x.duration_ms != null ? escHtml(String(x.duration_ms)) + ' мс' : '—') + '</td></tr>';
    }).join('');
    return '<h1>Мониторинг</h1>' +
      '<div class="cards">' +
      '<div class="card"><div class="card-label">Статус API</div><div class="card-value">' + (apiOnline ? 'в сети' : 'нет связи') + '</div></div>' +
      '<div class="card"><div class="card-label">База SQLite</div><div class="card-value">' + (apiOnline ? (dbOk ? 'норма' : 'ошибка') : '—') + '</div></div>' +
      '<div class="card"><div class="card-label">Сессия вкладки (ч)</div><div class="card-value">' + uptimeHours + '</div></div>' +
      '<div class="card"><div class="card-label">Кампаний</div><div class="card-value">' + db.campaigns.length + '</div></div>' +
      '<div class="card"><div class="card-label">Средний бюджет</div><div class="card-value">' + avgBudget.toLocaleString() + ' ₽</div></div>' +
      '<div class="card"><div class="card-label">Записей в журнале (показ)</div><div class="card-value">' + (monitorLogs || []).length + '</div></div>' +
      '</div>' +
      '<div class="dashboard-block"><h3>Журнал событий (system_logs)</h3>' +
      '<p class="muted">Сервер пишет импорт и сброс демо; клиент — время загрузки данных. Для курсовой это базовая фиксация состояния и длительности операций.</p>' +
      (logTable
        ? renderTable(['Время (UTC)', 'Уровень', 'Источник', 'Сообщение', 'Длит.'], logTable)
        : '<p class="empty">' + (apiOnline ? 'Нет записей. Перейдите по разделам или выполните импорт.' : 'Нет связи с сервером — журнал доступен только когда API в сети.') + '</p>') +
      '</div>' +
      '<div class="dashboard-block"><h3>Операционные сигналы</h3><p class="muted">Проверяйте статус API и таблицу журнала при сбоях импорта или долгой загрузке.</p></div>';
  }

  function renderDocs() {
    return '<h1>Эксплуатационная документация</h1>' +
      '<div class="dashboard-block"><h3>Развертывание</h3><p class="muted">1) npm install 2) npm start 3) открыть http://localhost:3000</p></div>' +
      '<div class="dashboard-block"><h3>Резервное копирование</h3><p class="muted">Файл БД: data/ris.sqlite. Рекомендуется ежедневная копия.</p></div>' +
      '<div class="dashboard-block"><h3>Роли и права</h3><p class="muted">Администратор: полный доступ. Менеджер: операционное управление. Аналитик: чтение аналитики. Гость: демонстрационный просмотр.</p></div>' +
      '<div class="dashboard-block"><h3>Сопровождение</h3><p class="muted">Проверка API /api/health, восстановление демо-данных кнопкой на дашборде.</p></div>';
  }

  function renderProfile() {
    var user = {};
    try { user = JSON.parse(localStorage.getItem('ris_user') || '{}'); } catch (e) {}
    var theme = localStorage.getItem('ris_theme') || 'dark';
    var role = user.role || 'guest';
    var roleHint = {
      admin: 'Вы можете управлять всеми разделами системы.',
      manager: 'Вы можете редактировать рабочие данные по проектам.',
      analyst: 'У вас доступ к аналитике и отчетам без редактирования.',
      guest: 'У вас демонстрационный доступ только к основным разделам.'
    };
    return '<h1>Профиль</h1><div class="profile-form">' +
      '<div class="form-group"><label>Роль</label><div class="profile-role">' + ruRole(role) + '</div><div class="muted">' + (roleHint[role] || '') + '</div></div>' +
      '<div class="form-group"><label>Имя</label><input type="text" id="profile-name" value="' + (user.name || '') + '"></div>' +
      '<div class="form-group"><label>Тема</label><select id="profile-theme"><option value="dark"' + (theme === 'dark' ? ' selected' : '') + '>Тёмная</option><option value="light"' + (theme === 'light' ? ' selected' : '') + '>Светлая</option></select></div>' +
      '<button class="btn btn-primary" id="btn-save-profile">Сохранить</button></div>';
  }

  function pageIntro(page) {
    var map = {
      users: ['Пользователи', 'Управление доступом к системе и ролями.'],
      clients: ['Клиенты', 'Карточки заказчиков и их рекламные бюджеты.'],
      employees: ['Сотрудники', 'Команда, участвующая в ведении кампаний.'],
      channels: ['Каналы', 'Рекламные площадки и типы размещения.'],
      campaigns: ['Кампании', 'Основной реестр рекламных активностей.'],
      expenses: ['Расходы', 'Финансовые операции по клиентам и проектам.'],
      creatives: ['Креативы', 'Материалы кампаний и их форматы.'],
      kpis: ['KPI', 'Показатели эффективности по кампаниям.'],
      tasks: ['Задачи', 'План работ и текущие поручения команды.'],
      comments: ['Комментарии', 'Внутренние заметки по объектам системы.'],
      notifications: ['Уведомления', 'События импорта, отчетов и изменений.'],
      analytics: ['Аналитика', 'Сводная динамика расходов и результативности.'],
      reports: ['Отчёты', 'Архив отчётов для контроля и защиты проекта.'],
      import: ['Импорт данных', 'Загрузка статистики из рекламных источников.'],
      monitor: ['Мониторинг', 'Состояние системы и ключевые метрики.'],
      docs: ['Документация', 'Краткие инструкции по запуску и поддержке.'],
      profile: ['Профиль', 'Персональные параметры и тема интерфейса.']
    };
    var item = map[page];
    if (!item) return '';
    return '<section class="page-intro"><div class="page-intro-title">' + item[0] + '</div><div class="page-intro-text">' + item[1] + '</div></section>';
  }

  function quickSummary() {
    var totalBudget = db.clients.reduce(function (s, c) { return s + (c.budget || 0); }, 0);
    var totalSpent = db.expenses.reduce(function (s, x) { return s + (x.amount || 0); }, 0);
    var unread = db.notifications.filter(function (n) { return !n.read; }).length;
    return '<div class="quick-grid">' +
      '<div class="quick-card"><div class="quick-card-label">Кампании</div><div class="quick-card-value">' + db.campaigns.length + '</div></div>' +
      '<div class="quick-card"><div class="quick-card-label">Бюджет / расход</div><div class="quick-card-value">' + totalBudget.toLocaleString() + ' / ' + totalSpent.toLocaleString() + ' ₽</div></div>' +
      '<div class="quick-card"><div class="quick-card-label">Непрочитанные уведомления</div><div class="quick-card-value">' + unread + '</div></div>' +
      '</div>';
  }

  function addEntity(type) {
    var entityMap = {
      user: 'users',
      client: 'clients',
      employee: 'employees',
      channel: 'channels',
      campaign: 'campaigns',
      expense: 'expenses',
      creative: 'creatives',
      kpi: 'kpis',
      report: 'reports',
      task: 'tasks',
      comment: 'comments',
      notification: 'notifications'
    };
    var entity = entityMap[type];
    var payload = null;

    if (!canEditData()) {
      alert('Недостаточно прав: редактирование доступно только менеджеру и администратору.');
      return;
    }

    if (type === 'user') {
      var uName = prompt('Имя пользователя:');
      if (!uName) return;
      payload = { name: uName, email: prompt('Электронная почта:') || '', role: prompt('Роль (admin / manager / analyst):') || 'manager' };
    } else if (type === 'client') {
      var cName = prompt('Название клиента:');
      if (!cName) return;
      payload = { name: cName, email: prompt('Электронная почта:') || '', phone: prompt('Телефон:') || '', budget: parseNumberInput(prompt('Бюджет:')) };
    } else if (type === 'employee') {
      var fio = prompt('ФИО сотрудника:');
      if (!fio) return;
      payload = { fio: fio, position: prompt('Должность:') || 'Менеджер', email: prompt('Электронная почта:') || '' };
    } else if (type === 'channel') {
      var ch = prompt('Название канала:');
      if (!ch) return;
      payload = { name: ch, type: prompt('Тип площадки (context или social):') || 'context' };
    } else if (type === 'campaign') {
      var name = prompt('Название кампании:');
      if (!name) return;
      payload = {
        name: name,
        client_id: parseInt(prompt('ID клиента:') || '0', 10) || null,
        channel_id: parseInt(prompt('ID канала:') || '0', 10) || null,
        budget: parseNumberInput(prompt('Бюджет:')),
        spent: parseNumberInput(prompt('Расход:')),
        status: prompt('Статус (active, draft, paused, completed):') || 'draft'
      };
    } else if (type === 'expense') {
      payload = { client_id: parseInt(prompt('ID клиента:') || '0', 10) || null, category: prompt('Категория:') || 'Прочее', amount: parseNumberInput(prompt('Сумма:')), date: prompt('Дата YYYY-MM-DD:') || new Date().toISOString().slice(0, 10) };
    } else if (type === 'creative') {
      payload = { campaign_id: parseInt(prompt('ID кампании:') || '0', 10) || null, type: prompt('Тип:') || 'Баннер', format: prompt('Формат:') || 'jpg', file_url: prompt('URL файла:') || '' };
    } else if (type === 'kpi') {
      payload = { campaign_id: parseInt(prompt('ID кампании:') || '0', 10) || null, ctr: parseNumberInput(prompt('CTR %:')), cpc: parseNumberInput(prompt('CPC:')), roi: parseNumberInput(prompt('ROI %:')) };
    } else if (type === 'report') {
      payload = { campaign_id: parseInt(prompt('ID кампании:') || '0', 10) || null, period: prompt('Период (YYYY-MM):') || '', roi: parseNumberInput(prompt('ROI %:')), pdf_url: prompt('URL PDF:') || '' };
    } else if (type === 'task') {
      payload = { campaign_id: parseInt(prompt('ID кампании:') || '0', 10) || null, title: prompt('Текст задачи:') || 'Новая задача', status: prompt('Статус (open, in_progress, done):') || 'open', assignee_id: parseInt(prompt('ID сотрудника:') || '0', 10) || null };
    } else if (type === 'comment') {
      var entityName = prompt('Тип объекта (campaign или task):', 'campaign');
      if (entityName === null) return;
      var entityIdRaw = prompt('ID сущности:', '1');
      if (entityIdRaw === null) return;
      var commentText = prompt('Комментарий:');
      if (commentText === null) return;
      var authorName = prompt('Автор:', 'Сотрудник');
      if (authorName === null) return;
      payload = {
        entity: entityName || 'campaign',
        entity_id: parseInt(entityIdRaw || '0', 10) || 0,
        text: commentText,
        author: authorName || 'Сотрудник'
      };
    } else if (type === 'notification') {
      var defaultUserId = getCurrentUserId();
      payload = { user_id: parseInt(prompt('ID пользователя:', defaultUserId == null ? '' : String(defaultUserId)) || '0', 10) || null, text: prompt('Текст уведомления:') || '', read: false, date: new Date().toISOString().slice(0, 10) };
    }
    if (!payload || !entity) return;
    if (!apiOnline) {
      var createdLocal = createLocal(entity, payload);
      if (entity === 'campaigns') {
        createLocal('reports', {
          campaign_id: createdLocal.id,
          period: new Date().toISOString().slice(0, 7),
          roi: 0,
          pdf_url: '/reports/report.html'
        });
      }
      render();
      return;
    }
    request('/' + entity, { method: 'POST', body: JSON.stringify(payload) })
      .then(function () { return render(); })
      .catch(function (e) { alert('Ошибка: ' + e.message); });
  }

  function deleteEntity(type, id) {
    if (!canEditData()) {
      alert('Недостаточно прав: удаление доступно только менеджеру и администратору.');
      return;
    }
    if (!confirm('Удалить запись?')) return;
    if (!apiOnline) {
      deleteLocal(type, id);
      render();
      return;
    }
    request('/' + type + '/' + id, { method: 'DELETE' })
      .then(function () { return render(); })
      .catch(function (e) { alert('Ошибка: ' + e.message); });
  }

  function editExpense(id) {
    if (!canEditData()) {
      alert('Недостаточно прав.');
      return;
    }
    var e = db.expenses.find(function (x) { return x.id === id; });
    if (!e) return;
    var category = prompt('Категория:', e.category || '');
    if (category === null) return;
    var amount = parseNumberInput(prompt('Сумма:', String(e.amount || 0)));
    var date = prompt('Дата YYYY-MM-DD:', e.date || new Date().toISOString().slice(0, 10));
    if (date === null) return;
    var patch = { category: category, amount: amount, date: date };
    if (!apiOnline) {
      updateLocal('expenses', id, patch);
      render();
      return;
    }
    request('/expenses/' + id, { method: 'PUT', body: JSON.stringify(patch) })
      .then(function () { return render(); })
      .catch(function (err) { alert('Ошибка: ' + err.message); });
  }

  function bindEvents() {
    var saveProfile = document.getElementById('btn-save-profile');
    if (saveProfile) {
      saveProfile.onclick = function () {
        var user = {};
        try { user = JSON.parse(localStorage.getItem('ris_user') || '{}'); } catch (e) {}
        user.name = document.getElementById('profile-name').value || 'Пользователь';
        localStorage.setItem('ris_user', JSON.stringify(user));
        var theme = document.getElementById('profile-theme').value;
        localStorage.setItem('ris_theme', theme);
        document.body.classList.toggle('theme-light', theme === 'light');
        render();
      };
    }

    main.onclick = function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.dataset.action;
      var id = parseInt(btn.dataset.id || '0', 10);

      if (action === 'add-user') addEntity('user');
      else if (action === 'add-client') addEntity('client');
      else if (action === 'add-employee') addEntity('employee');
      else if (action === 'add-channel') addEntity('channel');
      else if (action === 'add-campaign') addEntity('campaign');
      else if (action === 'add-expense') addEntity('expense');
      else if (action === 'add-creative') addEntity('creative');
      else if (action === 'add-kpi') addEntity('kpi');
      else if (action === 'add-report') addEntity('report');
      else if (action === 'add-task') addEntity('task');
      else if (action === 'add-comment') addEntity('comment');
      else if (action === 'add-notification') addEntity('notification');
      else if (action === 'del-user') deleteEntity('users', id);
      else if (action === 'del-client') deleteEntity('clients', id);
      else if (action === 'del-employee') deleteEntity('employees', id);
      else if (action === 'del-channel') deleteEntity('channels', id);
      else if (action === 'del-campaign') deleteEntity('campaigns', id);
      else if (action === 'del-expense') deleteEntity('expenses', id);
      else if (action === 'edit-expense') editExpense(id);
      else if (action === 'del-creative') deleteEntity('creatives', id);
      else if (action === 'del-kpi') deleteEntity('kpis', id);
      else if (action === 'del-report') deleteEntity('reports', id);
      else if (action === 'del-task') deleteEntity('tasks', id);
      else if (action === 'del-comment') deleteEntity('comments', id);
      else if (action === 'del-notification') deleteEntity('notifications', id);
      else if (action === 'reset-demo') {
        if (!canEditData()) return;
        if (!apiOnline) {
          seedLocalDemoData();
          render();
          return;
        }
        request('/reset', { method: 'POST' })
          .then(function () { return render(); })
          .catch(function () {
            seedLocalDemoData();
            render();
          });
      }
      else if (action === 'toggle-notification') {
        if (!canEditData()) {
          alert('Недостаточно прав.');
          return;
        }
        var n = db.notifications.find(function (x) { return x.id === id; });
        if (!n) return;
        if (!apiOnline) {
          updateLocal('notifications', id, { read: !n.read });
          render();
          return;
        }
        request('/notifications/' + id, { method: 'PUT', body: JSON.stringify({ read: !n.read }) })
          .then(function () { return render(); })
          .catch(function (e) { alert('Ошибка: ' + e.message); });
      }
      else if (action === 'run-file-import') {
        if (!canEditData()) {
          alert('Недостаточно прав для импорта.');
          return;
        }
        if (!apiOnline) {
          alert('Импорт выполняется на сервере в SQLite. Запустите приложение (npm start) и обновите страницу.');
          return;
        }
        var input = document.getElementById('import-file-input');
        var file = input && input.files && input.files[0];
        if (!file) {
          alert('Выберите файл CSV или JSON.');
          return;
        }
        var fname = file.name || 'upload';
        var ext = (fname.split('.').pop() || '').toLowerCase();
        var format = ext === 'json' ? 'json' : 'csv';
        var reader = new FileReader();
        reader.onload = function () {
          var content = String(reader.result || '');
          request('/import/file', {
            method: 'POST',
            body: JSON.stringify({
              format: format,
              content: content,
              filename: fname,
              notify_user_id: getCurrentUserId() || 1
            })
          })
            .then(function (res) {
              var msg = 'Импорт завершён. Записано строк: ' + (res.inserted || 0) + ', пропущено (дубликаты): ' + (res.skipped_duplicates || 0);
              if (res.errors && res.errors.length) msg += '\nОшибок по строкам: ' + res.errors.length + ' (см. ответ API при отладке)';
              alert(msg);
              return render();
            })
            .catch(function (e) { alert('Ошибка импорта: ' + e.message); });
        };
        reader.readAsText(file, 'UTF-8');
      }
    };

    var finput = document.getElementById('import-file-input');
    var prev = document.getElementById('import-preview');
    var fstatus = document.getElementById('import-file-status');
    if (finput && prev) {
      finput.onchange = function () {
        var f = finput.files[0];
        if (fstatus) {
          if (f) {
            fstatus.textContent = f.name;
            fstatus.classList.add('has-file');
          } else {
            fstatus.textContent = 'Файл не выбран';
            fstatus.classList.remove('has-file');
          }
        }
        if (!f) {
          prev.textContent = '';
          return;
        }
        var r = new FileReader();
        r.onload = function () {
          var t = String(r.result || '');
          var lines = t.split(/\r?\n/);
          prev.textContent = lines.slice(0, 15).join('\n') + (lines.length > 15 ? '\n…' : '');
        };
        r.readAsText(f, 'UTF-8');
      };
    }
  }

  function render() {
    if (!sessionStorage.getItem('ris_logged_in')) {
      loginScreen.style.display = 'flex';
      appScreen.style.display = 'none';
      return Promise.resolve();
    }
    loginScreen.style.display = 'none';
    appScreen.style.display = 'flex';
    main.innerHTML = '<p class="empty">Загрузка...</p>';
    return loadAllData().then(function () {
      var page = getPage();
      if (page === 'monitor' && apiOnline) {
        return request('/health')
          .then(function (h) {
            monitorHealth = h || {};
            return request('/logs?limit=35');
          })
          .then(function (rows) {
            monitorLogs = rows || [];
          })
          .catch(function () {
            monitorHealth = {};
            monitorLogs = [];
          });
      }
      monitorHealth = {};
      monitorLogs = [];
      return Promise.resolve();
    }).then(function () {
      navActive();
      var page = getPage();
      if (!canAccessPage(page)) {
        location.hash = '#/dashboard';
        page = 'dashboard';
      }
      if (page === 'dashboard') main.innerHTML = renderDashboard();
      else if (page === 'users') main.innerHTML = quickSummary() + pageIntro(page) + renderUsers();
      else if (page === 'clients') main.innerHTML = quickSummary() + pageIntro(page) + renderClients();
      else if (page === 'employees') main.innerHTML = quickSummary() + pageIntro(page) + renderEmployees();
      else if (page === 'channels') main.innerHTML = quickSummary() + pageIntro(page) + renderChannels();
      else if (page === 'campaigns') main.innerHTML = quickSummary() + pageIntro(page) + renderCampaigns();
      else if (page === 'expenses') main.innerHTML = quickSummary() + pageIntro(page) + renderExpenses();
      else if (page === 'creatives') main.innerHTML = quickSummary() + pageIntro(page) + renderCreatives();
      else if (page === 'kpis') main.innerHTML = quickSummary() + pageIntro(page) + renderKpis();
      else if (page === 'tasks') main.innerHTML = quickSummary() + pageIntro(page) + renderTasks();
      else if (page === 'comments') main.innerHTML = quickSummary() + pageIntro(page) + renderComments();
      else if (page === 'notifications') main.innerHTML = quickSummary() + pageIntro(page) + renderNotifications();
      else if (page === 'reports') main.innerHTML = quickSummary() + pageIntro(page) + renderReports();
      else if (page === 'analytics') main.innerHTML = quickSummary() + pageIntro(page) + renderAnalytics();
      else if (page === 'import') main.innerHTML = quickSummary() + pageIntro(page) + renderImport();
      else if (page === 'monitor') main.innerHTML = quickSummary() + pageIntro(page) + renderMonitor();
      else if (page === 'docs') main.innerHTML = quickSummary() + pageIntro(page) + renderDocs();
      else if (page === 'profile') main.innerHTML = quickSummary() + pageIntro(page) + renderProfile();
      else main.innerHTML = renderDashboard();
      bindEvents();
    });
  }

  document.body.addEventListener('click', function (e) {
    if (e.target.id === 'btn-logout') {
      sessionStorage.removeItem('ris_logged_in');
      loginScreen.style.display = 'flex';
      appScreen.style.display = 'none';
      location.hash = '';
    }
  });

  document.addEventListener('click', function (e) {
    var dd = document.getElementById('profile-dropdown');
    if (!dd) return;
    if (e.target.closest('#btn-profile')) dd.classList.toggle('open');
    else if (!e.target.closest('.profile-dropdown')) dd.classList.remove('open');
  });

  document.getElementById('btn-menu').addEventListener('click', function () {
    document.querySelector('.sidebar').classList.toggle('open');
  });
  document.querySelectorAll('.nav-link').forEach(function (link) {
    link.addEventListener('click', function () {
      document.querySelector('.sidebar').classList.remove('open');
    });
  });

  if (localStorage.getItem('ris_theme') === 'light') document.body.classList.add('theme-light');
  window.addEventListener('hashchange', render);
  window.appRender = render;
  render();
})();
