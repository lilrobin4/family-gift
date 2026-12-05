import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export async function localStore(path = '.data/family-gift.sqlite') {
  const { DatabaseSync } = await import('node:sqlite');
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS organizers (id TEXT PRIMARY KEY, username TEXT NOT NULL, handle TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS organizer_sessions (hash TEXT PRIMARY KEY, organizer_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS local_room_owner ON rooms(json_extract(data, '$.ownerId'));`);
  return {
    auth: {
      async addAccount(a) {
        return !!db.prepare('INSERT INTO organizers VALUES (?,?,?,?,?) ON CONFLICT(handle) DO NOTHING').run(a.id,a.username,a.key,a.salt,a.passwordHash).changes;
      },
      async findAccount(key) { return db.prepare('SELECT id, username, salt, password_hash AS passwordHash FROM organizers WHERE handle=?').get(key); },
      async addSession(hash, id, expiresAt) {
        db.prepare('DELETE FROM organizer_sessions WHERE expires_at <= ?').run(Date.now());
        db.prepare('INSERT INTO organizer_sessions VALUES (?,?,?)').run(hash,id,expiresAt);
      },
      async getSession(hash, now) {
        return db.prepare('SELECT o.id, o.username FROM organizer_sessions s JOIN organizers o ON o.id=s.organizer_id WHERE s.hash=? AND s.expires_at>?').get(hash,now) || null;
      },
      async deleteSession(hash) { db.prepare('DELETE FROM organizer_sessions WHERE hash=?').run(hash); },
      async ownedRooms(id) {
        return db.prepare("SELECT id, json_extract(data,'$.recipient') AS recipient, json_extract(data,'$.occasion') AS occasion FROM rooms WHERE json_extract(data,'$.ownerId')=?").all(id);
      },
    },
    async create(room) { db.prepare('INSERT INTO rooms VALUES (?,?)').run(room.id, JSON.stringify(room)); },
    async get(id) { const row = db.prepare('SELECT data FROM rooms WHERE id=?').get(id); return row ? JSON.parse(row.data) : null; },
    async update(id, fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = db.prepare('SELECT data FROM rooms WHERE id=?').get(id);
        if (!row) throw Object.assign(new Error('Room not found.'), { status: 404 });
        const room = JSON.parse(row.data); const result = fn(room);
        db.prepare('UPDATE rooms SET data=? WHERE id=?').run(JSON.stringify(room), id);
        db.exec('COMMIT'); return result;
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    close() { db.close(); }
  };
}

export async function productionStore() {
  const { getDatabase } = await import('@netlify/database');
  const { pool } = getDatabase();
  return {
    auth: {
      async addAccount(a) {
        const result = await pool.query('INSERT INTO family_gift_organizers VALUES($1,$2,$3,$4,$5) ON CONFLICT(handle) DO NOTHING', [a.id,a.username,a.key,a.salt,a.passwordHash]);
        return result.rowCount === 1;
      },
      async findAccount(key) {
        const { rows } = await pool.query('SELECT id, username, salt, password_hash AS "passwordHash" FROM family_gift_organizers WHERE handle=$1', [key]);
        return rows[0];
      },
      async addSession(hash, id, expiresAt) {
        await pool.query('DELETE FROM family_gift_sessions WHERE expires_at <= $1', [Date.now()]);
        await pool.query('INSERT INTO family_gift_sessions VALUES($1,$2,$3)', [hash,id,expiresAt]);
      },
      async getSession(hash, now) {
        const { rows } = await pool.query('SELECT o.id,o.username FROM family_gift_sessions s JOIN family_gift_organizers o ON o.id=s.organizer_id WHERE s.hash=$1 AND s.expires_at>$2', [hash,now]);
        return rows[0] || null;
      },
      async deleteSession(hash) { await pool.query('DELETE FROM family_gift_sessions WHERE hash=$1', [hash]); },
      async ownedRooms(id) {
        const { rows } = await pool.query("SELECT id, data->>'recipient' AS recipient, data->>'occasion' AS occasion FROM family_gift_rooms WHERE data->>'ownerId'=$1", [id]);
        return rows;
      },
    },
    async create(room) { await pool.query('INSERT INTO family_gift_rooms(id,data) VALUES($1,$2)', [room.id, JSON.stringify(room)]); },
    async get(id) { const { rows } = await pool.query('SELECT data FROM family_gift_rooms WHERE id=$1', [id]); return rows[0]?.data ?? null; },
    async update(id, fn) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const { rows } = await c.query('SELECT data FROM family_gift_rooms WHERE id=$1 FOR UPDATE', [id]);
        if (!rows[0]) throw Object.assign(new Error('Room not found.'), { status: 404 });
        const room = rows[0].data; const result = fn(room);
        await c.query('UPDATE family_gift_rooms SET data=$1 WHERE id=$2', [JSON.stringify(room), id]);
        await c.query('COMMIT'); return result;
      } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    }
  };
}
