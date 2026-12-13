import { request } from './api.js';

export function loginAdmin({ username, password }) {
  return request('/admin/session', { method: 'POST', body: { username, password } });
}

export function getAdminMenus(token, signal) {
  return request('/menus?available=false', { token, signal });
}

export function createMenu(token, payload) {
  return request('/menus', { method: 'POST', token, body: payload });
}

export function updateMenu(token, slug, patch) {
  return request(`/menus/${encodeURIComponent(slug)}`, { method: 'PATCH', token, body: patch });
}

export function deleteMenu(token, slug) {
  return request(`/menus/${encodeURIComponent(slug)}`, { method: 'DELETE', token });
}

export function uploadMenuImage(token, file) {
  const body = new FormData();
  body.append('file', file);
  return request('/admin/uploads', { method: 'POST', token, body });
}
