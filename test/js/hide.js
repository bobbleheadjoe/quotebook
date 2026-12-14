// Hides every Obsidian window of this test instance: invisible, click-through, never keyboard focus, and keeps
// drawing when covered. setFocusable(false) doesn't take focus away from a window that already had it at launch
// (macOS), so each window is also blurred, and the run stops if one is still focused.
const r = window.require('@electron/remote');
const hide = (w) => { w.setOpacity(0); w.setIgnoreMouseEvents(true); w.setFocusable(false); w.blur(); w.webContents.setBackgroundThrottling(false); };
r.BrowserWindow.getAllWindows().forEach(hide);
r.app.on('browser-window-created', (e, w) => hide(w));
document.activeElement?.blur?.();
await new Promise((res) => setTimeout(res, 300));
const focused = r.BrowserWindow.getAllWindows().filter((w) => w.isFocused()).length;
if (focused) { r.app.hide(); throw new Error(`${focused} test window(s) still had keyboard focus; hid the app`); }
return r.BrowserWindow.getAllWindows().map((w) => [w.getOpacity(), w.isFocusable(), w.isFocused()]);
