const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { EventEmitter } = require('node:events');
const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');
const SCOPES = {
  gmail: 'https://www.googleapis.com/auth/gmail.metadata',
  calendar: 'https://www.googleapis.com/auth/calendar.events.readonly',
  calendars: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly'
};
function clientConfig(json) {
  const c = json?.installed;
  if (!c || typeof c.client_id !== 'string' || !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(c.client_id)) throw Error('Choisissez le JSON OAuth d’une application de bureau Google.');
  if (c.client_secret !== undefined && (typeof c.client_secret !== 'string' || c.client_secret.length > 2000)) throw Error('Configuration Google invalide.');
  return { client_id: c.client_id, ...(c.client_secret ? { client_secret: c.client_secret } : {}) };
}
function blankData() { return { mail: { items: [], unread: null, error: '', enabled: false }, calendar: { items: [], error: '', enabled: false }, syncedAt: null }; }
class GoogleService extends EventEmitter {
  constructor({ folder, secure, openExternal, fetcher = fetch, authTimeout = 180000 }) {
    super(); Object.assign(this, { folder, secure, openExternal, fetch: fetcher, authTimeout });
    this.config = null; this.tokens = null; this.phase = 'disconnected'; this.error = ''; this.data = blankData(); this.generation = 0; this.disk = Promise.resolve();
  }
  snapshot() { return structuredClone({ revision:this.revision||0, configured: Boolean(this.config), secureStorage: this.secure.available(), connected: Boolean(this.tokens), phase: this.phase, error: this.error, ...this.data }); }
  emitState() { this.revision=(this.revision||0)+1;this.emit('state', this.snapshot()); }
  assertSecure() { if (!this.secure.available()) throw Error('Un stockage sécurisé du système est nécessaire pour connecter Google.'); }
  async loadFile(name) { try { const bytes=await fs.readFile(path.join(this.folder, name));this.assertSecure(); return JSON.parse(this.secure.decrypt(bytes)); } catch (error) { if (error.code === 'ENOENT') return null; throw Error('Les identifiants Google locaux ne peuvent pas être déchiffrés. Réimportez la configuration.'); } }
  writeFile(name, value, generation = this.generation) {
    const job = this.disk.catch(() => {}).then(async () => {
      if (generation !== this.generation) return;
      this.assertSecure(); await fs.mkdir(this.folder, { recursive: true });
      const target = path.join(this.folder, name);
      await fs.writeFile(target + '.tmp', this.secure.encrypt(JSON.stringify(value)), { mode: 0o600 });
      await fs.rename(target + '.tmp', target);
    }); this.disk = job; return job;
  }
  async init() {
    try { this.config = await this.loadFile('client.enc'); this.tokens = this.config ? await this.loadFile('session.enc') : null; }
    catch (error) { this.error = error.message; }
    this.phase = this.tokens ? 'connected' : 'disconnected'; return this.snapshot();
  }
  async configure(json) {
    if (this.connecting) throw Error('Annulez d’abord la connexion en cours.');
    const config = clientConfig(json); this.assertSecure(); await this.disconnect();
    await this.writeFile('client.enc', config);this.config = config; this.error = ''; this.emitState(); return this.snapshot();
  }
  async connect() {
    if (this.connecting) return this.connecting;
    if (!this.config) throw Error('Importez d’abord la configuration OAuth Google dans les paramètres.');
    this.assertSecure();const generation=++this.generation;this.syncing=null;this.refreshing=null;this.error = ''; this.phase = 'connecting'; this.emitState();
    const task = this.authorize(generation).then(async tokens => {
      if (generation !== this.generation) throw Error('Connexion annulée.');
      await this.writeFile('session.enc', tokens, generation);if(generation!==this.generation)throw Error('Connexion annulée.');this.tokens = tokens;this.data=blankData(); this.phase = 'connected'; this.error = ''; this.emitState(); return this.sync();
    }).catch(error => { if (generation === this.generation) { this.phase = this.tokens ? 'connected' : 'disconnected'; this.error = error.message; this.emitState(); } throw error; }).finally(() => { if (this.connecting === task) this.connecting = null; });
    this.connecting = task; return task;
  }
  async authorize(generation) {
    const state = randomBytes(32).toString('base64url'), verifier = randomBytes(48).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    let redirect, timer, settled = false, exchanging = false, resolveCode, rejectCode;
    const codePromise = new Promise((resolve, reject) => { resolveCode = resolve; rejectCode = reject; });
    // Attach a handler immediately so a browser-open failure/cancel cannot create an unhandled rejection.
    codePromise.catch(() => {});
    const server = http.createServer((request, response) => {
      response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
      response.setHeader('Cache-Control', 'no-store'); response.setHeader('Content-Type', 'text/plain; charset=utf-8');
      let url;try{if(request.url.length>8192)throw Error('URL');url=new URL(request.url, 'http://127.0.0.1');}catch{response.writeHead(400).end('Demande invalide.');return;}
      if (request.method !== 'GET' || url.pathname !== '/oauth/callback' || settled || exchanging) { response.writeHead(404).end('Route inconnue.'); return; }
      const incoming = Buffer.from(url.searchParams.get('state') || ''), expected = Buffer.from(state);
      if (incoming.length !== expected.length || !timingSafeEqual(incoming, expected)) { response.writeHead(403).end('Demande de connexion invalide.'); return; }
      const code = url.searchParams.get('code');
      if (url.searchParams.has('error') || !code) { response.end('Connexion non autorisée. Vous pouvez revenir dans Orbit.'); settled = true; rejectCode(Error('La connexion Google a été refusée ou annulée.')); return; }
      exchanging = true; response.end('Autorisation reçue. Revenez dans Orbit pour terminer la connexion.'); resolveCode(code);
    });
    const cancel = () => { if (!settled) { settled = true; rejectCode(Error('Connexion Google annulée.')); } server.close(); server.closeAllConnections(); };
    this.cancelAuth = cancel;
    try {
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
      if (generation !== this.generation) throw Error('Connexion annulée.');
      redirect = 'http://127.0.0.1:' + server.address().port + '/oauth/callback';
      timer = setTimeout(cancel, this.authTimeout); timer.unref();
      const params = new URLSearchParams({ client_id: this.config.client_id, redirect_uri: redirect, response_type: 'code', scope: Object.values(SCOPES).join(' '), state, code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent select_account' });
      await this.openExternal('https://accounts.google.com/o/oauth2/v2/auth?' + params);
      const code = await codePromise;
      if (generation !== this.generation) throw Error('Connexion annulée.');
      const result = await this.tokenRequest({ ...this.config, code, code_verifier: verifier, redirect_uri: redirect, grant_type: 'authorization_code' });
      if (!result.access_token || !result.refresh_token) throw Error('Google n’a pas fourni de session persistante. Réessayez la connexion.');
      settled = true;
      return { access_token: result.access_token, refresh_token: result.refresh_token, expires: Date.now() + Number(result.expires_in || 3600) * 1000, scope: result.scope || Object.values(SCOPES).join(' ') };
    } finally { clearTimeout(timer); server.close(); server.closeAllConnections(); if (this.cancelAuth === cancel) this.cancelAuth = null; }
  }
  async jsonRequest(url, options = {}) {
    const response = await this.fetch(url, { ...options, signal: AbortSignal.timeout(15000), redirect: 'error' });
    const chunks = []; let size = 0;
    for await (const chunk of response.body) { size += chunk.length; if (size > 2 * 1024 * 1024) throw Error('Réponse Google trop volumineuse.'); chunks.push(Buffer.from(chunk)); }
    let json; try { json = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw Error('Réponse Google invalide.'); }
    if (!response.ok) {
      const error = Error(response.status === 401 ? 'Votre session Google doit être reconnectée.' : response.status === 403 ? 'Accès Google refusé. Vérifiez les API activées et les autorisations accordées.' : response.status === 429 ? 'Trop de requêtes Google. Réessayez plus tard.' : 'Le service Google est indisponible.');
      error.status = response.status; error.invalidGrant = json.error === 'invalid_grant'; throw error;
    } return json;
  }
  tokenRequest(values) { return this.jsonRequest('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(values).toString() }); }
  async accessToken(force = false) {
    if (!this.tokens) throw Error('Connectez votre compte Google.');
    if (!force && this.tokens.expires > Date.now() + 60000) return this.tokens.access_token;
    if (this.refreshing) return this.refreshing;
    const generation = this.generation, previous = this.tokens;
    const job = (async () => {
      try {
        const result = await this.tokenRequest({ ...this.config, refresh_token: previous.refresh_token, grant_type: 'refresh_token' });
        if (generation !== this.generation) throw Error('Session déconnectée.');
        if (!result.access_token) throw Error('Session Google invalide.');
        this.tokens = { ...previous, access_token: result.access_token, refresh_token: result.refresh_token || previous.refresh_token, expires: Date.now() + Number(result.expires_in || 3600) * 1000 };
        await this.writeFile('session.enc', this.tokens, generation); return this.tokens.access_token;
      } catch (error) { if (error.invalidGrant && generation === this.generation) { await this.disconnect(); this.error = 'Votre autorisation Google a expiré ou a été révoquée. Reconnectez-vous.'; this.emitState(); } throw error; }
    })().finally(() => { if (this.refreshing === job) this.refreshing = null; }); this.refreshing = job; return job;
  }
  async api(url, retry = true) {
    const target = new URL(url);
    if (target.protocol !== 'https:' || !['gmail.googleapis.com', 'www.googleapis.com'].includes(target.hostname)) throw Error('Adresse Google non autorisée.');
    const generation=this.generation;if(this.phase==='connecting')throw Error('Connexion Google en cours.');const token = await this.accessToken();if(generation!==this.generation)throw Error('Session déconnectée.');
    try { return await this.jsonRequest(target.href, { headers: { Authorization: 'Bearer ' + token } }); }
    catch (error) { if (retry && error.status === 401 && generation===this.generation) { await this.accessToken(true); return this.api(url, false); } throw error; }
  }
  async mailData() {
    const root = 'https://gmail.googleapis.com/gmail/v1/users/me';
    const [label, list, profile] = await Promise.all([this.api(root + '/labels/INBOX'), this.api(root + '/messages?labelIds=INBOX&maxResults=8'), this.api(root + '/profile')]);
    const items = await Promise.all((list.messages || []).slice(0, 8).map(async message => {
      const value = await this.api(root + '/messages/' + encodeURIComponent(message.id) + '?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date');
      const header = name => String((value.payload?.headers || []).find(h => h.name.toLowerCase() === name)?.value || '').slice(0, 2000);
      return { id: value.id, threadId: value.threadId, from: header('from'), subject: header('subject') || '(Sans objet)', date: Number(value.internalDate) || Date.parse(header('date')) || null, unread: value.labelIds?.includes('UNREAD') === true };
    })); return { account: String(profile.emailAddress || ''), items: items.sort((a, b) => (b.date || 0) - (a.date || 0)), unread: Number.isInteger(label.messagesUnread) ? label.messagesUnread : null, error: '', enabled: true };
  }
  async calendarData() {
    const root = 'https://www.googleapis.com/calendar/v3';
    let pageToken, calendars = [];const hasList=(this.tokens?.scope||'').split(' ').includes(SCOPES.calendars);
    if(hasList)do { const result = await this.api(root + '/users/me/calendarList?' + new URLSearchParams({ maxResults: '250', ...(pageToken ? { pageToken } : {}) })); calendars.push(...(result.items || [])); pageToken = result.nextPageToken; } while (pageToken && calendars.length < 500);
    const selected = calendars.filter(c => !c.deleted && !/#weeknum@group\.v\.calendar\.google\.com/i.test(c.id||'') && !/^(?:num[eé]ros? de semaines?|week numbers?)$/i.test((c.summary||'').trim()) && (c.primary || c.selected)).slice(0, 25);
    if (!selected.length&&(!hasList||!calendars.length)) selected.push({ id: 'primary', summary: 'Agenda principal' });
    const parameters = new URLSearchParams({ timeMin: new Date().toISOString(), timeMax: new Date(Date.now() + 30 * 86400000).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '20' });
    const results = await Promise.allSettled(selected.map(async calendar => {
      const value = await this.api(root + '/calendars/' + encodeURIComponent(calendar.id) + '/events?' + parameters);
      return (value.items || []).filter(e => e.status !== 'cancelled' && e.start && (e.start.dateTime || e.start.date)).map(e => ({ id: calendar.id + ':' + e.id, title: String(e.summary || '(Sans titre)').slice(0, 2000), start: e.start.dateTime || e.start.date, end: e.end?.dateTime || e.end?.date || null, allDay: Boolean(e.start.date), calendar: String(calendar.summary || ''), location: String(e.location || '').slice(0, 2000), url: safeGoogleLink(e.htmlLink, 'calendar.google.com') }));
    }));
    const successful = results.filter(r => r.status === 'fulfilled');
    if (!successful.length && results.length) throw results[0].reason;
    return { items: successful.flatMap(r => r.value).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).slice(0, 20), error: results.some(r => r.status === 'rejected') ? 'Certains agendas sont momentanément inaccessibles.' : '', enabled: true };
  }
  async sync() {
    if (!this.tokens||this.phase==='connecting') return this.snapshot(); if (this.syncing) return this.syncing;
    const generation = this.generation, scopes = new Set((this.tokens.scope || '').split(' ')); this.phase = 'syncing'; this.emitState();
    const job = (async () => {
      const [mail, calendar] = await Promise.allSettled([scopes.has(SCOPES.gmail) ? this.mailData() : Promise.resolve({ items: [], unread: null, enabled: false, error: 'L’accès Gmail n’a pas été accordé.' }), scopes.has(SCOPES.calendar) ? this.calendarData() : Promise.resolve({ items: [], enabled: false, error: 'L’accès à Google Agenda n’a pas été accordé.' })]);
      if (generation !== this.generation) return this.snapshot();
      for (const [key, result] of [['mail', mail], ['calendar', calendar]]) this.data[key] = result.status === 'fulfilled' ? result.value : { ...this.data[key], error: result.reason.message };
      this.data.syncedAt = Date.now(); this.phase = 'connected'; this.error = ''; this.emitState(); return this.snapshot();
    })().finally(() => { if (this.syncing === job) this.syncing = null; }); this.syncing = job; return job;
  }
  cancelConnect() { this.generation++;this.cancelAuth?.();this.phase=this.tokens?'connected':'disconnected';this.error='Connexion Google annulée.';this.emitState();return this.snapshot(); }
  async disconnect() {
    this.generation++; this.cancelAuth?.(); this.tokens = null; this.phase = 'disconnected'; this.data = blankData(); this.error = ''; this.syncing = null; this.refreshing = null;
    const job = this.disk.catch(() => {}).then(() => Promise.all(['session.enc','session.enc.tmp'].map(name=>fs.unlink(path.join(this.folder,name)).catch(error=>{if(error.code!=='ENOENT')throw error;})))); this.disk = job; await job; this.emitState(); return this.snapshot();
  }
  dispose() { this.generation++; this.cancelAuth?.(); this.tokens = null; this.data = blankData(); }
}
function safeGoogleLink(value, host) { try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && !url.port && (url.hostname === host || (host==='calendar.google.com'&&url.hostname==='www.google.com'&&url.pathname==='/calendar/event')) ? url.href : null; } catch { return null; } }
module.exports = { GoogleService, clientConfig, SCOPES, safeGoogleLink };
