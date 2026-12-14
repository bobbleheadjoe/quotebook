await app.plugins.disablePlugin('quotebook'); await app.plugins.enablePlugin('quotebook');
const p = app.plugins.plugins['quotebook'];
for (let i = 0; i < 40 && !p?.library?.scanned; i++) await new Promise((r) => setTimeout(r, 250));
return { loaded: !!p, version: app.plugins.manifests['quotebook'].version, mine: p.library.mineCount(), pool: p.library.size() };
