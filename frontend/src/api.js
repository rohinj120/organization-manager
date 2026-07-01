const BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4000/api';

async function request(path, options = {}) {

  const token = localStorage.getItem('token');

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token) {

    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(BASE + path, {
    ...options,
    headers
  });

  if (res.status === 401) {

  console.log('401 Unauthorized');

  return;
}

  const data = await res.json();

  if (!res.ok) {

    throw new Error(
      data.detail || 'Error'
    );
  }

  return data;
}

export const api = {

  get: (path) => request(path),

  post: (path, body) =>
    request(path, {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  put: (path, body) =>
    request(path, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),

  del: (path) =>
    request(path, {
      method: 'DELETE'
    })
};