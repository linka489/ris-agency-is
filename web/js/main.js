/* ИС рекламной компании — логика (API + fallback на localStorage) */
import * as api from './api.js';

let useApi = false;
let clients = [];
let campaigns = [];
let channels = [];
let statistics = [];

const defaultChannels = [
  { id: 1, name: 'Яндекс.Директ' },
  { id: 2, name: 'Google Ads' },
  { id: 3, name: 'VK Реклама' },
  { id: 4, name: 'MyTarget' }
];

async function init() {
  try {
    const health = await api.apiHealth();
    useApi = !!health;
    if (useApi) {
      [clients, campaigns, channels] = await Promise.all([
        api.apiClients(),
        api.apiCampaigns(),
        api.apiChannels()
      ]);
    } else {
      clients = JSON.parse(localStorage.getItem('ris_clients') || '[]');
      campaigns = JSON.parse(localStorage.getItem('ris_campaigns') || '[]');
      channels = defaultChannels;
    }
  } catch {
    clients = JSON.parse(localStorage.getItem('ris_clients') || '[]');
    campaigns = JSON.parse(localStorage.getItem('ris_campaigns') || '[]');
    channels = defaultChannels;
  }
  render();
}

function saveData() {
  if (!useApi) {
    localStorage.setItem('ris_clients', JSON.stringify(clients));
    localStorage.setItem('ris_campaigns', JSON.stringify(campaigns));
    localStorage.setItem('ris_statistics', JSON.stringify(statistics));
  }
}

function getPage() {
  const hash = (location.hash || '#/').slice(1) || '/';
  return hash === '/' ? 'dashboard' : hash.slice(1).split('/')[0];
}

function render() {
  const main = document.getElementById('main-content');
  const page = getPage();
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset.page === page);
  });
  main.innerHTML = '<p class="loading">Загрузка...</p>';
  if (page === 'dashboard') loadDashboard(main);
  else if (page === 'clients') { main.innerHTML = renderClients(); bindEvents(); }
  else if (page === 'campaigns') loadCampaigns(main);
  else if (page === 'campaign') loadCampaignDetail(main, location.hash.split('/')[2]);
  else if (page === 'monitor') loadMonitor(main);
}

async function loadDashboard(main) {
  try {
    if (useApi) {
      const data = await api.apiAnalyticsDashboard();
      main.innerHTML = renderDashboardFromApi(data);
    } else {
      statistics = JSON.parse(localStorage.getItem('ris_statistics') || '[]');
      main.innerHTML = renderDashboard();
    }
    bindEvents();
  } catch (e) {
    main.innerHTML = `<p class="loading">Ошибка: ${e.message}</p>`;
  }
}

function renderDashboardFromApi(data) {
  const m = data.metrics || {};
  const top = (data.topCampaigns || []).slice(0, 7);
  const maxVal = Math.max(...top.map(c => parseFloat(c.budget) || 0), 1);
  const chartBars = top.map(c => {
    const h = ((parseFloat(c.budget) || 0) / maxVal) * 100;
    return `<div class="chart-bar" style="height: ${h}%" title="${c.name}: ${c.budget} ₽"></div>`;
  }).join('');

  return `
    <h1>Дашборд ${useApi ? '<span style="font-size:0.7rem;color:var(--success)">(API)</span>' : ''}</h1>
    <div class="cards">
      <div class="card"><div class="card-label">Кампаний</div><div class="card-value">${data.campaigns?.total || 0}</div></div>
      <div class="card"><div class="card-label">Клиентов</div><div class="card-value">${data.clients?.total || 0}</div></div>
      <div class="card"><div class="card-label">Бюджет (₽)</div><div class="card-value">${(data.campaigns?.total_budget || 0).toLocaleString()}</div></div>
      <div class="card"><div class="card-label">Расход (₽)</div><div class="card-value">${(data.campaigns?.total_spent || 0).toLocaleString()}</div></div>
      <div class="card"><div class="card-label">Показов</div><div class="card-value">${(m.impressions || 0).toLocaleString()}</div></div>
      <div class="card"><div class="card-label">Кликов</div><div class="card-value">${(m.clicks || 0).toLocaleString()}</div></div>
      <div class="card"><div class="card-label">CTR %</div><div class="card-value">${(m.ctr || 0).toFixed(2)}</div></div>
      <div class="card"><div class="card-label">CPC (₽)</div><div class="card-value">${(m.cpc || 0).toFixed(2)}</div></div>
    </div>
    <h3 style="margin-bottom: 1rem;">Топ кампаний по бюджету</h3>
    <div class="chart">${chartBars}</div>
    <h3 style="margin: 2rem 0 1rem;">Последние кампании</h3>
    <div class="list">
      ${top.slice(0, 5).map(c => `
        <a href="#/campaign/${c.id}" class="list-item">
          <span>${c.name}</span>
          <span class="list-item-meta">${c.client_name || ''} · ${(c.spent || 0).toLocaleString()} ₽</span>
        </a>
      `).join('') || '<p class="loading">Нет кампаний</p>'}
    </div>
  `;
}

function renderDashboard() {
  const totalBudget = campaigns.reduce((s, c) => s + (c.budget || 0), 0);
  const totalSpent = campaigns.reduce((s, c) => s + (c.spent || 0), 0);
  const totalImpressions = statistics.reduce((s, st) => s + (st.impressions || 0), 0);
  const totalClicks = statistics.reduce((s, st) => s + (st.clicks || 0), 0);
  const ctr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(2) : 0;
  const cpc = totalClicks > 0 ? (statistics.reduce((s, st) => s + (st.cost || 0), 0) / totalClicks).toFixed(2) : 0;
  const top = campaigns.slice().sort((a, b) => (b.spent || 0) - (a.spent || 0)).slice(0, 7);
  const maxVal = Math.max(...top.map(c => c.budget || 0), 1);
  const chartBars = top.map(c => {
    const h = ((c.budget || 0) / maxVal) * 100;
    return `<div class="chart-bar" style="height: ${h}%" title="${c.name}: ${c.budget} ₽"></div>`;
  }).join('');

  return `
    <h1>Дашборд <span style="font-size:0.7rem;color:var(--text-muted)">(локально)</span></h1>
    <div class="cards">
      <div class="card"><div class="card-label">Кампаний</div><div class="card-value">${campaigns.length}</div></div>
      <div class="card"><div class="card-label">Клиентов</div><div class="card-value">${clients.length}</div></div>
      <div class="card"><div class="card-label">Бюджет (₽)</div><div class="card-value">${totalBudget.toLocaleString()}</div></div>
      <div class="card"><div class="card-label">Расход (₽)</div><div class="card-value">${totalSpent.toLocaleString()}</div></div>
      <div class="card"><div class="card-label">Показов</div><div class="card-value">${totalImpressions.toLocaleString()}</div></div>
      <div class="card"><div class="card-label">Кликов</div><div class="card-value">${totalClicks.toLocaleString()}</div></div>
      <div class="card"><div class="card-label">CTR %</div><div class="card-value">${ctr}</div></div>
      <div class="card"><div class="card-label">CPC (₽)</div><div class="card-value">${cpc}</div></div>
    </div>
    <h3 style="margin-bottom: 1rem;">Топ кампаний по бюджету</h3>
    <div class="chart">${chartBars}</div>
    <h3 style="margin: 2rem 0 1rem;">Последние кампании</h3>
    <div class="list">
      ${top.slice(0, 5).map(c => {
        const client = clients.find(cl => cl.id === c.client_id);
        return `<a href="#/campaign/${c.id}" class="list-item">
          <span>${c.name}</span>
          <span class="list-item-meta">${client ? client.name : ''} · ${(c.spent || 0).toLocaleString()} ₽</span>
        </a>`;
      }).join('') || '<p class="loading">Нет кампаний</p>'}
    </div>
  `;
}

function renderClients() {
  return `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
      <h1>Клиенты ${useApi ? '<span style="font-size:0.7rem;color:var(--success)">(API)</span>' : ''}</h1>
      <button class="btn btn-primary" id="btn-add-client">+ Добавить клиента</button>
    </div>
    <div id="client-form" class="form" style="display: none;"></div>
    <div class="list" id="clients-list">
      ${clients.map(c => `
        <div class="list-item" data-id="${c.id}">
          <div>
            <strong>${c.name}</strong>
            ${c.industry ? `<span style="margin-left: 0.5rem; color: var(--text-muted)">(${c.industry})</span>` : ''}
            <div class="list-item-meta">${c.email || ''} · ${c.phone || ''}</div>
          </div>
          <div style="display: flex; gap: 0.5rem;">
            <span>${Number(c.budget || 0).toLocaleString()} ₽</span>
            <button class="btn btn-secondary btn-edit-client" data-id="${c.id}">Изменить</button>
            <button class="btn btn-danger btn-delete-client" data-id="${c.id}">Удалить</button>
          </div>
        </div>
      `).join('') || '<p class="loading">Нет клиентов</p>'}
    </div>
  `;
}

async function loadCampaigns(main) {
  try {
    if (useApi) {
      campaigns = await api.apiCampaigns();
    }
  } catch {}
  main.innerHTML = renderCampaigns();
  bindEvents();
}

function renderCampaigns() {
  return `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
      <h1>Кампании ${useApi ? '<span style="font-size:0.7rem;color:var(--success)">(API)</span>' : ''}</h1>
      <button class="btn btn-primary" id="btn-add-campaign">+ Новая кампания</button>
    </div>
    <div id="campaign-form" class="form" style="display: none;"></div>
    <div class="list">
      ${campaigns.map(c => {
        const client = clients.find(cl => cl.id === c.client_id);
        const ch = channels.find(ch => ch.id === c.channel_id);
        return `
          <div class="list-item" data-id="${c.id}">
            <div>
              <a href="#/campaign/${c.id}" style="font-weight: 600; color: inherit; text-decoration: none;">${c.name}</a>
              <div class="list-item-meta">${client?.name || c.client_name || ''} · ${ch?.name || c.channel_name || ''} · ${c.status || 'draft'}</div>
            </div>
            <div style="display: flex; gap: 1rem;">
              <span>${(c.spent || 0).toLocaleString()} / ${(c.budget || 0).toLocaleString()} ₽</span>
              <button class="btn btn-danger btn-delete-campaign" data-id="${c.id}">Удалить</button>
            </div>
          </div>
        `;
      }).join('') || '<p class="loading">Нет кампаний</p>'}
    </div>
  `;
}

async function loadCampaignDetail(main, id) {
  let c, stats = [];
  try {
    if (useApi) {
      [c, stats] = await Promise.all([api.apiCampaignGet(id), api.apiAnalyticsCampaign(id)]);
      campaigns = campaigns.map(x => x.id === c.id ? c : x);
    } else {
      c = campaigns.find(ca => ca.id === parseInt(id));
      statistics = JSON.parse(localStorage.getItem('ris_statistics') || '[]');
      stats = statistics.filter(s => s.campaign_id === parseInt(id)).sort((a, b) => a.date.localeCompare(b.date));
    }
  } catch (e) {
    main.innerHTML = `<p class="loading">Ошибка: ${e.message}</p>`;
    return;
  }
  if (!c) { main.innerHTML = '<p>Кампания не найдена</p>'; return; }
  main.innerHTML = renderCampaignDetail(c, stats);
  bindEvents();
}

function renderCampaignDetail(c, stats) {
  const client = clients.find(cl => cl.id === c.client_id) || { name: c.client_name };
  const ch = channels.find(ch => ch.id === c.channel_id) || { name: c.channel_name };
  const chartBars = stats.slice(-14).map(s => {
    const maxC = Math.max(...stats.map(x => x.impressions || 0), 1);
    const h = ((s.impressions || 0) / maxC) * 100;
    return `<div class="chart-bar" style="height: ${h}%" title="${s.date}: ${s.impressions} показов"></div>`;
  }).join('');

  const importSources = useApi
    ? `<select id="import-source"><option value="yandex">Яндекс.Директ</option><option value="google">Google Ads</option><option value="vk">VK Реклама</option></select>
       <button class="btn btn-primary" id="btn-import-stats">Импорт</button>`
    : `<button class="btn btn-primary" id="btn-import-stats">Импорт (mock, локально)</button>`;

  return `
    <div style="margin-bottom: 1rem;">
      <a href="#/campaigns" style="color: var(--text-muted); text-decoration: none;">← Кампании</a>
    </div>
    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.5rem;">
      <div>
        <h1 style="font-size: 1.5rem; margin-bottom: 0.25rem;">${c.name}</h1>
        <div class="list-item-meta">${client?.name || ''} · ${ch?.name || ''}</div>
      </div>
      <div style="display: flex; gap: 0.5rem; align-items: center;">${importSources}</div>
    </div>
    <div class="cards" style="grid-template-columns: repeat(4, 1fr);">
      <div class="card"><div class="card-label">Бюджет</div><div class="card-value">${(c.budget || 0).toLocaleString()} ₽</div></div>
      <div class="card"><div class="card-label">Расход</div><div class="card-value">${(c.spent || 0).toLocaleString()} ₽</div></div>
      <div class="card"><div class="card-label">Показы</div><div class="card-value">${stats.reduce((s, x) => s + (parseInt(x.impressions) || 0), 0).toLocaleString()}</div></div>
      <div class="card"><div class="card-label">Клики</div><div class="card-value">${stats.reduce((s, x) => s + (parseInt(x.clicks) || 0), 0).toLocaleString()}</div></div>
    </div>
    <h3 style="margin: 2rem 0 1rem;">Статистика по дням</h3>
    ${stats.length > 0 ? `
      <div class="chart">${chartBars}</div>
      <table style="width: 100%; margin-top: 1rem; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid var(--border);">
            <th style="text-align: left; padding: 0.5rem;">Дата</th>
            <th style="text-align: right; padding: 0.5rem;">Показы</th>
            <th style="text-align: right; padding: 0.5rem;">Клики</th>
            <th style="text-align: right; padding: 0.5rem;">Расход</th>
          </tr>
        </thead>
        <tbody>
          ${stats.slice(-14).reverse().map(s => `
            <tr style="border-bottom: 1px solid var(--border);">
              <td style="padding: 0.5rem;">${s.date}</td>
              <td style="text-align: right;">${(s.impressions || 0).toLocaleString()}</td>
              <td style="text-align: right;">${(s.clicks || 0).toLocaleString()}</td>
              <td style="text-align: right;">${(s.cost || 0).toLocaleString()} ₽</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : '<p class="loading">Нет данных. Нажмите «Импорт» для загрузки.</p>'}
  `;
}

async function loadMonitor(main) {
  if (!useApi) {
    main.innerHTML = '<p class="loading">Мониторинг доступен только при работе с API (запущенный сервер).</p>';
    return;
  }
  try {
    const data = await api.apiMonitor();
    main.innerHTML = `
      <h1>Мониторинг ИС</h1>
      <div class="cards" style="grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));">
        <div class="card">
          <div class="card-label">Статус</div>
          <div class="card-value" style="color: var(--success);">${data.status}</div>
        </div>
        <div class="card">
          <div class="card-label">Uptime (сек)</div>
          <div class="card-value">${data.uptime_seconds}</div>
        </div>
        <div class="card">
          <div class="card-label">Heap (MB)</div>
          <div class="card-value">${data.memory?.heap_used_mb || '-'} / ${data.memory?.heap_total_mb || '-'}</div>
        </div>
        <div class="card">
          <div class="card-label">RSS (MB)</div>
          <div class="card-value">${data.memory?.rss_mb || '-'}</div>
        </div>
      </div>
      <p style="color: var(--text-muted); margin-top: 1rem;">Обновлено: ${data.timestamp}</p>
    `;
  } catch (e) {
    main.innerHTML = `<p class="loading">Ошибка: ${e.message}</p>`;
  }
}

function bindEvents() {
  const page = getPage();
  if (page === 'clients') bindClientsEvents();
  else if (page === 'campaigns') bindCampaignsEvents();
  else if (page === 'campaign') bindCampaignDetailEvents();
}

function bindClientsEvents() {
  document.getElementById('btn-add-client')?.addEventListener('click', () => showClientForm());
  document.querySelectorAll('.btn-edit-client').forEach(btn => {
    btn.addEventListener('click', () => showClientForm(parseInt(btn.dataset.id)));
  });
  document.querySelectorAll('.btn-delete-client').forEach(btn => {
    btn.addEventListener('click', () => deleteClient(parseInt(btn.dataset.id)));
  });
}

function showClientForm(editId) {
  const formEl = document.getElementById('client-form');
  if (!formEl) return;
  const client = editId ? clients.find(c => c.id === editId) : null;
  formEl.style.display = 'block';
  formEl.innerHTML = `
    <h3>${editId ? 'Редактирование' : 'Новый клиент'}</h3>
    <div class="form-row">
      <input type="text" id="client-name" placeholder="Название *" value="${client?.name || ''}" required>
      <input type="text" id="client-contact" placeholder="Контакт" value="${client?.contact_name || ''}">
      <input type="email" id="client-email" placeholder="Email" value="${client?.email || ''}">
      <input type="text" id="client-phone" placeholder="Телефон" value="${client?.phone || ''}">
      <input type="text" id="client-industry" placeholder="Отрасль" value="${client?.industry || ''}">
      <input type="number" id="client-budget" placeholder="Бюджет" value="${client?.budget ?? ''}">
    </div>
    <div class="form-actions">
      <button class="btn btn-primary" id="btn-save-client">Сохранить</button>
      <button class="btn btn-secondary" id="btn-cancel-client">Отмена</button>
    </div>
  `;
  document.getElementById('btn-save-client').addEventListener('click', () => saveClient(editId));
  document.getElementById('btn-cancel-client').addEventListener('click', () => { formEl.style.display = 'none'; });
}

async function saveClient(editId) {
  const name = document.getElementById('client-name')?.value?.trim();
  if (!name) return;
  const data = {
    name,
    contact_name: document.getElementById('client-contact')?.value?.trim() || '',
    email: document.getElementById('client-email')?.value?.trim() || '',
    phone: document.getElementById('client-phone')?.value?.trim() || '',
    industry: document.getElementById('client-industry')?.value?.trim() || '',
    budget: parseFloat(document.getElementById('client-budget')?.value) || 0
  };
  try {
    if (useApi && editId) {
      await api.apiClientUpdate(editId, data);
      clients = await api.apiClients();
    } else if (useApi) {
      await api.apiClientCreate(data);
      clients = await api.apiClients();
    } else {
      if (editId) {
        const idx = clients.findIndex(c => c.id === editId);
        if (idx >= 0) clients[idx] = { ...clients[idx], ...data };
      } else {
        const id = Math.max(0, ...clients.map(c => c.id)) + 1;
        clients.push({ id, ...data });
      }
      saveData();
    }
  } catch (e) {
    alert('Ошибка: ' + e.message);
    return;
  }
  document.getElementById('client-form').style.display = 'none';
  render();
}

async function deleteClient(id) {
  if (!confirm('Удалить клиента?')) return;
  try {
    if (useApi) {
      await api.apiClientDelete(id);
      clients = await api.apiClients();
      campaigns = await api.apiCampaigns();
    } else {
      clients = clients.filter(c => c.id !== id);
      campaigns = campaigns.filter(c => c.client_id !== id);
      saveData();
    }
  } catch (e) {
    alert('Ошибка: ' + e.message);
    return;
  }
  render();
}

function bindCampaignsEvents() {
  document.getElementById('btn-add-campaign')?.addEventListener('click', () => showCampaignForm());
  document.querySelectorAll('.btn-delete-campaign').forEach(btn => {
    btn.addEventListener('click', () => deleteCampaign(parseInt(btn.dataset.id)));
  });
}

function showCampaignForm() {
  const formEl = document.getElementById('campaign-form');
  if (!formEl) return;
  formEl.style.display = 'block';
  formEl.innerHTML = `
    <h3>Новая кампания</h3>
    <div class="form-row">
      <input type="text" id="campaign-name" placeholder="Название *" required>
      <select id="campaign-client">
        <option value="">— Клиент —</option>
        ${clients.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
      </select>
      <select id="campaign-channel">
        <option value="">— Канал —</option>
        ${channels.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
      </select>
      <input type="number" id="campaign-budget" placeholder="Бюджет">
      <select id="campaign-status">
        <option value="draft">Черновик</option>
        <option value="active">Активна</option>
        <option value="paused">На паузе</option>
      </select>
    </div>
    <div class="form-actions">
      <button class="btn btn-primary" id="btn-save-campaign">Создать</button>
      <button class="btn btn-secondary" id="btn-cancel-campaign">Отмена</button>
    </div>
  `;
  document.getElementById('btn-save-campaign').addEventListener('click', () => saveCampaign());
  document.getElementById('btn-cancel-campaign').addEventListener('click', () => { formEl.style.display = 'none'; });
}

async function saveCampaign() {
  const name = document.getElementById('campaign-name')?.value?.trim();
  if (!name) return;
  const clientId = document.getElementById('campaign-client')?.value;
  const channelId = document.getElementById('campaign-channel')?.value;
  const data = {
    name,
    client_id: clientId ? parseInt(clientId) : null,
    channel_id: channelId ? parseInt(channelId) : null,
    budget: parseFloat(document.getElementById('campaign-budget')?.value) || 0,
    status: document.getElementById('campaign-status')?.value || 'draft'
  };
  try {
    if (useApi) {
      await api.apiCampaignCreate(data);
      campaigns = await api.apiCampaigns();
    } else {
      const id = Math.max(0, ...campaigns.map(c => c.id)) + 1;
      campaigns.push({ id, ...data, spent: 0 });
      saveData();
    }
  } catch (e) {
    alert('Ошибка: ' + e.message);
    return;
  }
  document.getElementById('campaign-form').style.display = 'none';
  render();
}

async function deleteCampaign(id) {
  if (!confirm('Удалить кампанию?')) return;
  try {
    if (useApi) {
      await api.apiCampaignDelete(id);
      campaigns = await api.apiCampaigns();
    } else {
      campaigns = campaigns.filter(c => c.id !== id);
      statistics = statistics.filter(s => s.campaign_id !== id);
      saveData();
    }
  } catch (e) {
    alert('Ошибка: ' + e.message);
    return;
  }
  render();
}

function bindCampaignDetailEvents() {
  const btn = document.getElementById('btn-import-stats');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const id = location.hash.split('/')[2];
    const campaignId = parseInt(id);
    const source = document.getElementById('import-source')?.value || 'yandex';
    btn.disabled = true;
    try {
      if (useApi) {
        await api.apiImportStats(campaignId, source, 14);
        const [c, stats] = await Promise.all([api.apiCampaignGet(id), api.apiAnalyticsCampaign(id)]);
        campaigns = campaigns.map(x => x.id === c.id ? c : x);
        const main = document.getElementById('main-content');
        main.innerHTML = renderCampaignDetail(c, stats);
        bindCampaignDetailEvents();
      } else {
        for (let i = 0; i < 14; i++) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateStr = d.toISOString().slice(0, 10);
          const impressions = Math.floor(Math.random() * 5000) + 500;
          const clicks = Math.floor(impressions * (0.01 + Math.random() * 0.03));
          const cost = Math.round(clicks * (50 + Math.random() * 100) * 100) / 100;
          const existing = statistics.findIndex(s => s.campaign_id === campaignId && s.date === dateStr);
          const row = { campaign_id: campaignId, date: dateStr, impressions, clicks, cost };
          if (existing >= 0) statistics[existing] = row;
          else statistics.push(row);
        }
        const totalSpent = statistics.filter(s => s.campaign_id === campaignId).reduce((sum, s) => sum + (s.cost || 0), 0);
        const idx = campaigns.findIndex(ca => ca.id === campaignId);
        if (idx >= 0) campaigns[idx].spent = totalSpent;
        saveData();
        render();
      }
    } catch (e) {
      alert('Ошибка: ' + e.message);
    }
    btn.disabled = false;
  });
}

window.addEventListener('hashchange', render);
window.addEventListener('load', init);
