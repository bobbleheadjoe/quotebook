// Run before anything that focuses a text box: refuses if a test window could receive real typing.
const r = window.require('@electron/remote');
const focused = r.BrowserWindow.getAllWindows().filter((w) => w.isFocused() || w.isFocusable());
if (focused.length) { focused.forEach((w) => { w.setFocusable(false); w.blur(); }); throw new Error('a test window could take keyboard focus; blurred it, run again'); }
return 'no test window can take keyboard focus';
