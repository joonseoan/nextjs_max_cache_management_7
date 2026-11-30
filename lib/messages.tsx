import sql from 'better-sqlite3';
import { cacheTag, revalidateTag, unstable_cache } from 'next/cache';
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

// [IMPORTANT!!!]
// Not for the `fetch` function, we can use `cache` from React to memoize the function!
// After using `cache` function, it requests the data once, not twice even though
// page.tsx, and layout.tsx, both call this function.

// Additionally, like 'force-cache' in `fetch` function for data cache,
// We can use `unstable_cache` which is equivalent of `use cache.`
// It works in dev, prod, and even in serverless (cloud like Vercel)
// Also, if we want to maintain cache ever time we release the code, we must implement `unstable_cache`

// To break the cache, we can still implement `revalidatePath` or 
// `revalidateTag('messages')` in the addMessage function if we register `tag` here..
export const getMessages = unstable_cache(
  cache(async function getMessages() {
    console.log('Fetching messages from db');
    return db.prepare('SELECT * FROM messages').all();
  }),
  // ['messages']의 정확한 역할
  // 캐시 키(keyParts) 구성 요소
  // Next.js는 함수 이름, 인자(arguments), 그리고 이 두 번째 인자(['messages'])를 조합해 고유한 캐시 키를 만듭니다.
  // 같은 함수라도 keyParts가 다르면 별도의 캐시 항목으로 저장·조회됩니다.
  // 인자가 없는 함수의 구분자getMessages()처럼 매개변수가 없는 함수는 호출 인자만으로 캐시를 구분하기 어렵기 때문에,
  // 이 함수의 캐시 영역을 나타내는 고유 문자열('messages')을 명시해 주는 역할을 합니다.
  // 만든 캐시 키(['messages']와 함수/인자 조합)는 Next.js 서버 캐시(Data Cache)에서 데이터를 찾고, 저장하고, 구분하는 데 씁니다
  ['messages'],
  {
    tags: ['messages'], // register tag for `revalidateTag('message')` in add message function.
    // revalidate: 5, // 5 second
  }
);

// [IMPORTANT]
// export const getMessages = cache(async function getMessages() {
//   // [IMPORTANT]
//   // Please, mind that `use cache` and `use cache:remote` do not fully work in dev mode.

//   // Like `unstable_cache`, it makes cache first in cloud.
//   'use cache: remote';

//   // Unlike `unstable_cache`, it can't make cache first in cloud. The cache is broken in cloud after release.
//   // 'use cache'
//   // cacheTag('messages');
//   console.log('Fetching messages from db');
//   return db.prepare('SELECT * FROM messages').all();
// });




// export async function getMessages() {
//   'use cache';
//   cacheTag('msg');
//   console.log('Fetching messages from db');
//   return db.prepare('SELECT * FROM messages').all();
// }
