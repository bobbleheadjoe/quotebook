// Run once after launch: keeps every error the window logs, so the flows can check there were none.
if (!window.__qbErrors) {
  window.__qbErrors = [];
  const keep = (what) => window.__qbErrors.push(String(what).slice(0, 400));
  const err = console.error.bind(console);
  console.error = (...a) => { keep(a.map((x) => x?.stack ?? x).join(' ')); err(...a); };
  window.addEventListener('error', (e) => keep(e.error?.stack ?? e.message));
  window.addEventListener('unhandledrejection', (e) => keep(e.reason?.stack ?? e.reason));
}
return 'watching for errors';
