// Server-Version: normale WebSocket-Verbindung. Das Artefakt ersetzt diese Datei durch artifact/net.js.
export const ARTIFACT = false;
export const openSocket = () => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
