/**
 * API-слой для работы с backend
 * При ошибке сети использует localStorage как fallback
 */
const API = '/api';

async function request(url, options = {}) {
  try {
    const res = await fetch(API + url, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  } catch (e) {
    throw e;
  }
}

export async function apiHealth() {
  const res = await fetch(API + '/health');
  return res.ok ? res.json() : null;
}

export async function apiClients() {
  return request('/clients');
}

export async function apiClientGet(id) {
  return request('/clients/' + id);
}

export async function apiClientCreate(data) {
  return request('/clients', { method: 'POST', body: JSON.stringify(data) });
}

export async function apiClientUpdate(id, data) {
  return request('/clients/' + id, { method: 'PUT', body: JSON.stringify(data) });
}

export async function apiClientDelete(id) {
  await request('/clients/' + id, { method: 'DELETE' });
}

export async function apiCampaigns(clientId) {
  const q = clientId ? '?client_id=' + clientId : '';
  return request('/campaigns' + q);
}

export async function apiCampaignGet(id) {
  return request('/campaigns/' + id);
}

export async function apiCampaignCreate(data) {
  return request('/campaigns', { method: 'POST', body: JSON.stringify(data) });
}

export async function apiCampaignUpdate(id, data) {
  return request('/campaigns/' + id, { method: 'PUT', body: JSON.stringify(data) });
}

export async function apiCampaignDelete(id) {
  await request('/campaigns/' + id, { method: 'DELETE' });
}

export async function apiChannels() {
  return request('/channels');
}

export async function apiAnalyticsDashboard() {
  return request('/analytics/dashboard');
}

export async function apiAnalyticsCampaign(id) {
  return request('/analytics/campaign/' + id);
}

export async function apiImportStats(campaignId, source = 'yandex', days = 14) {
  return request('/import/stats', {
    method: 'POST',
    body: JSON.stringify({ campaign_id: campaignId, source, days })
  });
}

export async function apiMonitor() {
  return request('/monitor');
}
