// Reads what Spotify is playing, with the user's own Client ID. Read-only, and PKCE needs no secret.
import { parsePlayer } from './core.js';

// The public ID of the Spotify app this site signs in with. Not a secret.
// With it filled in, connecting is one button; empty, the Music sheet asks for one.
const APP_ID = '3ed1ad91eb054c59b663e1b9bdcb5979';

const TOKEN = 'https://accounts.spotify.com/api/token';
const redirect = location.origin + '/';
const box = localStorage;
let access = null, waitUntil = 0;

export const spotify = {
  redirect,
  ready: !!APP_ID,
  problem: '',
  get clientID() { return APP_ID || (box.getItem('spotifyClientID') ?? ''); },
  get connected() { return !!box.getItem('spotifyRefresh'); },

  async connect(clientID) {
    if (clientID) box.setItem('spotifyClientID', clientID.trim());
    const verifier = random(), state = random();
    box.setItem('spotifySignIn', JSON.stringify({ verifier, state }));
    location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
      client_id: this.clientID, response_type: 'code', redirect_uri: redirect, state,
      scope: 'user-read-playback-state', code_challenge_method: 'S256', code_challenge: await challenge(verifier),
    });
  },

  /** Call on page load. Returns null, 'connected' or a problem to show. */
  async finishConnecting() {
    const reply = new URLSearchParams(location.search);
    if (!reply.has('state')) return null;
    history.replaceState(null, '', '/');
    const saved = JSON.parse(box.getItem('spotifySignIn') ?? 'null');
    box.removeItem('spotifySignIn');
    if (!saved || reply.get('state') !== saved.state || !reply.get('code')) return "Spotify didn't allow the connection.";
    const token = await request({
      grant_type: 'authorization_code', code: reply.get('code'), redirect_uri: redirect, code_verifier: saved.verifier,
    });
    return token ? 'connected' : "Couldn't connect. Try logging in again.";
  },

  disconnect() { box.removeItem('spotifyRefresh'); access = null; },

  /** A song, null for nothing playing, or undefined when we couldn't find out. */
  async playing() {
    if (!this.connected) return null;
    if (Date.now() < waitUntil) return undefined;
    try {
      const token = access?.expires > Date.now() ? access.token
        : await request({ grant_type: 'refresh_token', refresh_token: box.getItem('spotifyRefresh') });
      if (!token) return undefined;
      const reply = await fetch('https://api.spotify.com/v1/me/player', { headers: { Authorization: `Bearer ${token}` } });
      if (reply.status === 200) { this.problem = ''; return parsePlayer(await reply.json()); }
      if (reply.status === 204) return null;
      if (reply.status === 403) this.problem = 'Spotify refused. The Spotify app\'s owner needs Premium, and your account must be on its user list.';
      if (reply.status === 401) access = null;
      if (reply.status === 429) waitUntil = Date.now() + (Number(reply.headers.get('Retry-After')) || 30) * 1000;
    } catch { /* offline */ }
    return undefined;
  },
};

async function request(fields) {
  try {
    const reply = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: spotify.clientID, ...fields }) });
    if (reply.status === 400 && fields.grant_type === 'refresh_token') spotify.disconnect();
    if (!reply.ok) return null;
    const data = await reply.json();
    access = { token: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
    if (data.refresh_token) box.setItem('spotifyRefresh', data.refresh_token);
    return access.token;
  } catch { return null; }
}

const base64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const random = () => base64(crypto.getRandomValues(new Uint8Array(48)));
const challenge = async v => base64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
