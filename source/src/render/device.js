// Shared PlayCanvas GraphicsDevice & Application holder for render modules.
let _app = null;
let _dev = null;
export function setApp(app) { _app = app; _dev = app.graphicsDevice; }
export const getApp = () => _app;
export const getDevice = () => _dev;
