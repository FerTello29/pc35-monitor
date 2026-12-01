// Aplica el tema guardado antes de pintar (evita parpadeo). Archivo externo por la CSP (sin scripts en línea).
try {
  var t = localStorage.getItem('pc35.theme') || 'dark';
  document.documentElement.setAttribute('data-bs-theme', t);
} catch (e) { /* almacenamiento bloqueado: se queda el tema claro */ }
