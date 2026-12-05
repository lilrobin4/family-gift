import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);
const duration = 7 * 24 * 60 * 60;
const cookieName = 'fg_organizer';
const attempts = new Map();
const digest = value => createHash('sha256').update(value).digest('hex');
const fail = (message, status) => { throw Object.assign(new Error(message), { status }); };
const newId = () => randomBytes(24).toString('base64url');

function sessionToken(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)fg_organizer=([\w-]{32})(?:;|$)/)?.[1];
}

function secureRequest(req) {
  return Boolean(req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https' || process.env.NETLIFY);
}

function sessionCookie(req, value, age) {
  return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secureRequest(req) ? '; Secure' : ''}`;
}

function limitAttempts(req, register) {
  const forwarded = process.env.NETLIFY ? req.headers['x-nf-client-connection-ip'] : undefined;
  const key = `${register ? 'register' : 'login'}:${forwarded || req.socket.remoteAddress}`;
  const now = Date.now();
  if (attempts.size > 2000) {
    for (const [id, window] of attempts) if (window.until <= now) attempts.delete(id);
    if (attempts.size > 2000 && !attempts.has(key)) fail('Too many attempts. Try again later.', 429);
  }
  let window = attempts.get(key);
  if (!window || window.until <= now) {
    window = { count: 0, until: now + 15 * 60 * 1000 };
    attempts.set(key, window);
  }
  if (++window.count > (register ? 10 : 30)) fail('Too many attempts. Try again later.', 429);
}

export async function getAccount(req, store) {
  const token = sessionToken(req);
  return token ? store.auth.getSession(digest(token), Date.now()) : null;
}

export async function accountRequest(req, res, store, action, readBody) {
  if (req.method === 'GET' && (action === 'account' || action === 'account/rooms')) {
    const account = await getAccount(req, store);
    if (action === 'account') return { account };
    if (!account) fail('Sign in as the organizer first.', 401);
    return { rooms: await store.auth.ownedRooms(account.id) };
  }

  if (req.method !== 'POST') fail('Method not allowed.', 405);
  if (action === 'account/logout') {
    const token = sessionToken(req);
    if (token) await store.auth.deleteSession(digest(token));
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    return { account: null };
  }
  if (action !== 'account/register' && action !== 'account/login') fail('Not found.', 404);

  const register = action === 'account/register';
  limitAttempts(req, register);
  const { username, password } = await readBody(req) || {};
  if (typeof username !== 'string' || !/^[a-z0-9_-]{3,32}$/i.test(username.trim())) {
    fail('Use 3–32 letters, numbers, dashes, or underscores for your username.', 400);
  }
  if (typeof password !== 'string' || Buffer.byteLength(password) > 256 || !password || (register && password.length < 12)) {
    fail('Use a password between 12 and 128 characters.', 400);
  }
  if (password.length > 128) fail('Use a password between 12 and 128 characters.', 400);

  const publicName = username.trim();
  const key = publicName.toLowerCase();
  let account;
  if (register) {
    const salt = randomBytes(16).toString('hex');
    const passwordHash = (await deriveKey(password, salt, 64)).toString('hex');
    account = { id: newId(), username: publicName };
    if (!await store.auth.addAccount({ ...account, key, salt, passwordHash })) fail('That username is already in use.', 409);
  } else {
    const stored = await store.auth.findAccount(key);
    const computed = await deriveKey(password, stored?.salt || 'invalid-account', 64);
    if (!stored || !timingSafeEqual(computed, Buffer.from(stored.passwordHash, 'hex'))) fail('Username or password is incorrect.', 401);
    account = { id: stored.id, username: stored.username };
  }

  const previous = sessionToken(req);
  if (previous) await store.auth.deleteSession(digest(previous));
  const token = newId();
  await store.auth.addSession(digest(token), account.id, Date.now() + duration * 1000);
  res.setHeader('Set-Cookie', sessionCookie(req, token, duration));
  return { account };
}
