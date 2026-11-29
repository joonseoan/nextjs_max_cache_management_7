import sql from 'better-sqlite3';
import { cacheTag, revalidateTag } from 'next/cache';
import { cache } from 'react';
// import { getMessages } from './messages';

export interface MessageDataProps {
  id: number;
  text: string;
};

const db = new sql('messages.db');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      text TEXT
    )`);
}

initDb();

export function addMessage(message: string) {
  revalidateTag('msg', { expire: 0 });
  db.prepare('INSERT INTO messages (text) VALUES (?)').run(message);
}

// [IMPORTANT]
// Not for the fetch function, we can use `cache` from React to memoize the function!
// After using `cache` function, it requests the data once, not twice even though
// page.tsx, and layout.tsx, both call this function.
export const getMessages = cache(function getMessages() {
  console.log('Fetching messages from db');
  return db.prepare('SELECT * FROM messages').all();
});

// export async function getMessages() {
//   'use cache';
//   cacheTag('msg');
//   console.log('Fetching messages from db');
//   return db.prepare('SELECT * FROM messages').all();
// }
