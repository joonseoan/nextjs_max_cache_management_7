# React 개발자를 위한 Next.js 캐시 입문

> 이 프로젝트의 메시지 목록과 메시지 등록 기능으로 배운다.
> 기준: Next.js 16.4.6. v14·v15와 달라진 점은 8장에서 비교한다.

처음에는 **1~6장**에서 네 가지 캐시를 이해하고, **7장**에서 현재 프로젝트에 맞는 저장·갱신 흐름을 살펴보자. 예제는 프로젝트의 코드와 주석에서 다룬 기능에 집중했다.

문서의 코드는 설명용이며 실제 앱 소스를 변경하지는 않았다. 일부만 보여 주는 예제에서 `db`는 [lib/messages.tsx](./lib/messages.tsx)의 SQLite 연결을 뜻한다.

## 1. 먼저, React와 다른 점부터

### 컴포넌트가 서버에서 실행될 수 있다

브라우저에서 React를 사용하면 보통 컴포넌트가 브라우저에서 실행되고, `useEffect` 등으로 API를 호출한다.

이 프로젝트의 `app/messages/page.tsx`와 `layout.tsx`는 **Server Component**다. 서버에서 데이터를 읽고 화면을 만들 수 있는 컴포넌트라는 뜻이다.

```tsx
// app/messages/page.tsx의 핵심 흐름
async function Message() {
  const messages = await getMessages();
  return <Messages messages={messages} />;
}
```

`getMessages()`의 DB 조회는 Next.js 서버에서 실행된다. 따라서 이 함수의 `console.log`는 브라우저 개발자 도구가 아니라 **서버 터미널**에서 확인한다.

### page와 layout이 함께 화면을 만든다

| 파일 | 이 프로젝트에서 하는 일 |
|---|---|
| `app/messages/page.tsx` | 메시지 목록 표시 |
| `app/messages/layout.tsx` | 제목과 메시지 개수 표시, 그 아래에 page 배치 |
| `lib/messages.tsx` | DB에서 메시지 읽기·추가하기 |
| `app/messages/new/page.tsx` | 새 메시지를 입력하고 저장하기 |

목록과 개수에 모두 메시지가 필요해서 **page와 layout이 각각 `getMessages()`를 호출**한다. 이 구조가 캐시를 배우는 출발점이다.

### form으로 서버 함수를 호출한다

```tsx
// 기존 NewMessagePage 내부 코드의 핵심
async function createMessage(formData: FormData) {
  'use server';

  const message = formData.get('message')?.toString() || '';
  addMessage(message);
  redirect('/messages');
}

// 컴포넌트의 반환 부분
<form action={createMessage}>...</form>
```

이처럼 폼 제출로 호출하는 서버 함수를 **Server Action**이라고 부른다. 여기서는 DB에 저장하고, `redirect`로 목록 페이지로 이동한다.

이제 질문이 생긴다. **DB에 새 메시지를 넣었는데 이전 목록이 보인다면 왜 그럴까?** 서버나 브라우저가 예전 결과를 기억하고 있을 수 있기 때문이다.

## 2. 네 가지 캐시는 무엇을 기억하는가?

캐시는 **이전에 만든 결과를 기억했다가 다시 사용하는 것**이다.

| 이름 | 쉽게 말하면 | 기억하는 곳 | 메시지 예제 |
|---|---|---|---|
| Request Memoization | 이번 화면을 만드는 동안 같은 일을 반복하지 않기 | 서버 | page와 layout의 중복 조회 줄이기 |
| Data Cache | 읽어 온 데이터를 다음 요청에도 사용하기 | 서버 | DB에서 읽은 메시지 배열 재사용 |
| Full Route Cache | 만들어 둔 페이지 결과 사용하기 | 서버 | 미리 만든 화면 결과 재사용 |
| Router Cache | 이동할 화면 정보를 브라우저에 기억하기 | 브라우저 | Link로 페이지 이동을 빠르게 하기 |

**요청**은 브라우저가 서버에 “이 페이지를 보여 주세요”라고 하는 것이다. **렌더링**은 컴포넌트를 실행해서 화면 결과를 만드는 일이다.

```text
브라우저에서 /messages를 연다
  → 서버가 메시지 데이터를 읽는다
  → 컴포넌트로 화면 결과를 만든다
  → 브라우저에 보낸다
```

Data Cache는 **데이터**, Full Route Cache는 **만들어진 화면 결과**를 기억한다. Request Memoization은 **화면을 만드는 동안의 반복 작업**을 줄인다. Router Cache는 **페이지를 이동하는 브라우저 쪽**에서 동작한다.

네 가지가 항상 전부 사용되는 것은 아니다. 어디의 결과가 재사용됐는지 구분하는 것이 중요하다.

## 3. Request Memoization: 이번 화면에서만 중복 제거

### 어떤 문제를 해결하는가?

```text
layout → 메시지 개수를 표시하려고 조회
page   → 메시지 내용을 표시하려고 조회
```

같은 화면을 만드는 동안 같은 데이터를 두 번 읽을 필요는 없다. 이런 반복을 줄이는 것이 Request Memoization이다.

### fetch는 같은 요청을 자동으로 중복 제거한다

프로젝트 주석에는 별도 백엔드에서 메시지를 읽는 예제가 있다.

```ts
async function getApiMessages() {
  const response = await fetch('http://localhost:8080/messages');
  return response.json();
}
```

같은 서버 렌더링 안에서 page와 layout이 이 함수를 호출하면, **URL과 옵션이 같은 GET fetch**를 중복 제거할 수 있다. Server Component에서 실행하는 fetch 기준이다.

다음 두 요청은 옵션이 다르므로 같은 요청으로 보지 않는다.

```ts
fetch('http://localhost:8080/messages', {
  headers: { 'X-ID': 'page' },
});

fetch('http://localhost:8080/messages', {
  headers: { 'X-ID': 'layout' },
});
```

`X-ID`로 요청 출처를 구분할 수 있지만, 그 차이 때문에 자동 중복 제거 대상도 달라진다.

### DB 조회는 React의 cache()로 감싼다

SQLite 조회는 fetch가 아니므로 별도로 감싼다.

```ts
import { cache } from 'react';

export const getMessages = cache(async function getMessages() {
  console.log('Fetching messages from db');
  return db.prepare('SELECT * FROM messages').all();
});
```

page와 layout이 이 파일에서 export한 **같은 함수**를 가져와 사용한다.

```text
이번 서버 렌더링:
  첫 getMessages() → DB 조회
  같은 getMessages() 호출 → 결과 재사용

다음 서버 렌더링:
  이전 렌더링의 메모를 사용하지 않고 새로 시작
```

### 언제 쓰고, 어떻게 끝나는가?

지금처럼 **page와 layout이 같은 데이터를 읽을 때** 좋다. 이번 렌더링이 끝나면 수명도 끝나므로 따로 만료 함수를 호출할 필요가 없다. 직접 적용한 React `cache()`를 사용하지 않으려면 감싸지 않은 원래 함수를 사용하면 된다.

**React `cache()`는 다음 방문에서도 DB 조회를 생략해 주는 기능이 아니다.** 그것은 다음 장의 역할이다.

v14·v15·v16 모두 이 구분은 같다. “v15에서는 같은 fetch도 항상 두 번 실행된다”는 프로젝트 주석은 일반 규칙으로 받아들이면 안 된다.

## 4. Data Cache: 다음 요청에도 데이터 재사용

### 어떤 문제를 해결하는가?

메시지가 그대로인데 사람이 페이지를 열 때마다 DB를 읽으면 같은 작업을 반복한다. Data Cache는 읽어 둔 **메시지 배열**을 다음 요청에서도 사용할 수 있게 한다.

```text
첫 요청   → DB 조회 → 메시지 배열 기억
다음 요청 → 기억한 메시지 배열 사용
```

### 현재 코드는 unstable_cache를 사용한다

실제 코드에는 React `cache()`도 함께 들어 있다. 두 기능을 구분하기 위해 여기서는 `unstable_cache`만 살펴보자.

```ts
import { unstable_cache } from 'next/cache';

export const getMessages = unstable_cache(
  async function getMessages() {
    return db.prepare('SELECT * FROM messages').all();
  },
  ['messages'],
  {
    tags: ['messages'],
    revalidate: 60,
  },
);
```

| 코드 | 역할 |
|---|---|
| 첫 번째 함수 | 캐시할 결과를 만드는 DB 조회 |
| 두 번째 인자 `['messages']` | 캐시를 구분하는 이름의 일부 |
| `tags: ['messages']` | 나중에 갱신할 데이터를 찾기 위한 라벨 |
| `revalidate: 60` | 60초 이후의 접근부터 데이터 갱신 가능 |

두 곳의 `'messages'`는 역할이 다르다. 두 번째 인자는 캐시를 구분하고, `tags`는 **어떤 캐시를 갱신할지** 표시한다.

`revalidate: 60`은 60초마다 DB를 읽는 타이머가 아니다. 시간이 지난 뒤 요청이 들어오면 이전 데이터를 먼저 보여 주며 뒤에서 갱신할 수 있다. 현재 실제 코드에서는 이 옵션이 주석 처리되어 있다.

### fetch로 읽는 경우 — v14·v15 방식

```ts
const response = await fetch('http://localhost:8080/messages', {
  cache: 'force-cache',
  next: { revalidate: 60, tags: ['messages'] },
});
```

`force-cache`로 응답을 기억하고, `revalidate`로 갱신 시점을 정하고, `tags`로 갱신용 라벨을 붙인다.

```ts
// 이 fetch의 응답을 다음 요청에 재사용하지 않기
fetch('http://localhost:8080/messages', { cache: 'no-store' });
```

`no-store`는 Data Cache를 사용하지 않는 설정이다. 3장에서 설명한 **한 렌더링 안의 중복 제거**까지 끄는 뜻은 아니다.

프로젝트 주석의 `revalidate: false`는 **캐시 끄기**가 아니다. 시간이 지났다는 이유로 갱신하지 않는 설정이다.

### 현재 v16 설정에서는 use cache를 배운다

`next.config.ts`에는 `cacheComponents: true`가 켜져 있다. 이 설정에서는 함수나 컴포넌트에 **캐시할 부분을 표시하는 방식**을 사용할 수 있다.

```ts
import { cacheLife, cacheTag } from 'next/cache';

export async function getMessages() {
  'use cache';
  cacheLife('minutes');
  cacheTag('messages');

  return db.prepare('SELECT * FROM messages').all();
}
```

```text
'use cache'          → 이 함수의 반환값을 기억하자
cacheLife('minutes') → 미리 정해진 minutes 수명 설정을 사용하자
cacheTag('messages') → 나중에 messages라는 라벨로 갱신하자
```

`minutes`는 “정확히 1분 뒤 삭제”라는 뜻이 아니라 Next.js가 준비한 설정 이름이다. 처음에는 `cacheLife`를 **얼마나 재사용할지 정하는 함수**로 이해하면 충분하다.

`'use cache'`는 컴포넌트 결과에도 적용할 수 있지만 여기서는 메시지 조회 함수에 집중하자. `unstable_cache`와 같은 목적에 사용할 수 있어도 모든 세부 동작까지 같은 것은 아니다.

### 언제 쓰고, 어떻게 갱신하는가?

메시지가 자주 바뀌지 않고 여러 방문자가 같은 목록을 볼 때 적합하다. **DB에 새 메시지를 넣었다고 기억한 배열이 자동으로 바뀌지는 않는다.** 저장 후 갱신하는 방법은 6장에서 살펴본다.

요청 간 데이터 재사용을 원하지 않으면 `unstable_cache` 또는 `'use cache'`를 적용하지 않는다. 다만 현재 SQLite 조회를 실제 요청 때 실행하려면 다음 장의 `connection()`도 알아야 한다.

## 5. Full Route Cache와 Router Cache: 화면 결과 재사용

### 5.1 Full Route Cache — 서버가 만든 페이지 결과

```text
Data Cache:
  메시지 배열을 기억한다.
  그 배열로 화면을 만드는 작업은 필요할 수 있다.

Full Route Cache:
  이미 만들어진 페이지 결과를 기억한다.
  같은 화면을 매번 처음부터 만들 필요가 줄어든다.
```

페이지 결과에는 HTML과 React가 화면을 구성하는 데 필요한 서버 컴포넌트 정보가 포함된다. 그 정보를 **RSC Payload**라고 부른다. 처음에는 “서버에서 만든 화면 정보”라고 읽으면 된다.

Next.js가 `pnpm build` 때 화면을 미리 만드는 것을 **정적 렌더링**, 실제 요청을 받은 뒤 만드는 것을 **동적 렌더링**이라고 한다.

#### v14·v15에서 배운 페이지 단위 설정

```tsx
// app/messages/page.tsx — 기존 방식
export const revalidate = 5;
```

정적으로 만들 수 있는 페이지에 위 설정을 쓰면 5초 이후 요청부터 페이지 결과를 갱신할 수 있다. 페이지 안의 데이터 설정도 영향을 준다.

```tsx
// 요청마다 만드는 방식을 선택하는 기존 설정
export const dynamic = 'force-dynamic';
```

`force-dynamic`은 페이지 렌더링뿐 아니라 fetch 캐싱에도 영향을 준다. 현재 프로젝트는 `cacheComponents: true`이므로 위 설정을 그대로 복사하는 대신, 캐시할 부분과 요청 때 실행할 부분을 나눠 작성한다.

#### 현재 프로젝트에서 요청 때 SQLite를 읽으려면

`connection()`은 **아래 작업을 실제 요청이 올 때 실행하라**는 뜻이다.

```ts
// lib/messages.tsx의 조회 함수를 바꾼다고 가정한 예제
import { cache } from 'react';
import { connection } from 'next/server';

export const getMessages = cache(async function getMessages() {
  await connection();
  return db.prepare('SELECT * FROM messages').all();
});
```

이 예제에서는 `unstable_cache`와 `'use cache'`를 적용하지 않았다. 요청 때 DB를 읽고, React `cache()`로 이번 렌더링의 중복만 줄인다.

현재 page와 layout의 `Suspense`는 기다리는 동안 보여 줄 화면을 정한다.

```tsx
<Suspense fallback={<p>Message is loading...</p>}>
  <Message />
</Suspense>
```

**Suspense만 추가한다고 매 요청마다 DB를 읽는 것은 아니다.** 이 프로젝트의 SQLite는 동기 방식으로 데이터를 읽기 때문에, 요청 때 읽으려는 의도를 `connection()`으로 알려 주는 것이 중요하다.

반대로 `connection()` 뒤에서도 `unstable_cache`로 감싼 함수를 부르면 저장된 데이터가 돌아올 수 있다. 요청 때 실행하는 것과 데이터 캐시를 없애는 것은 별개다.

#### 언제 유용한가?

같은 메시지 화면을 여러 방문자에게 반복해서 보여 줄 때 페이지 결과 재사용이 도움이 된다. 현재 v16 설정은 제목처럼 미리 만들 수 있는 부분과 요청 때 읽을 부분을 한 페이지에 함께 둘 수도 있다.

그래서 “v16은 use cache가 없으면 모든 것이 매 요청 다시 만들어진다”는 설명은 틀리다. 메시지 변경 후 관련 데이터 태그나 `/messages` 경로를 갱신하는 방법은 다음 장에서 확인한다.

### 5.2 Router Cache — 브라우저의 페이지 이동 정보

앞의 세 캐시는 서버에서 다뤘다. Router Cache는 **브라우저 메모리**에서 동작한다.

이 프로젝트의 메뉴는 `Link`를 사용한다.

```tsx
import Link from 'next/link';

<Link href="/messages">Messages</Link>
```

Next.js는 이동에 필요한 화면 정보를 브라우저에 기억할 수 있다. 클릭하기 전에 미리 가져오기도 하는데, 이것이 **prefetch**다.

```text
메시지 목록 → 새 메시지 페이지 → 메시지 목록

재사용할 수 있는 정보가 있으면
일부 정보를 다시 받는 작업을 줄일 수 있다.
```

공통 layout도 재사용할 수 있다. 그래서 모든 이동이 브라우저 전체 새로고침처럼 동작하지 않는다.

이 프로젝트에서는 다음 정도를 알아두면 된다.

- `Link`는 빠른 이동과 미리 가져오기 기능을 제공한다.
- `partialPrefetching: true`는 미리 준비할 수 있는 화면 부분을 가져오는 기능과 관련된다.
- 브라우저 새로고침은 브라우저의 메모리 캐시를 초기화하지만 서버의 Data Cache까지 지우지는 않는다.
- v15부터 일반 page 이동에서 이전 결과를 재사용하는 기본 정책이 줄었다. 그래도 layout이나 뒤로 가기까지 모든 재사용이 사라진 것은 아니다.

**현재 메뉴처럼 페이지 사이를 빠르게 이동할 때** 도움이 된다. 우선 `Link`의 기본 동작을 사용하면 충분하다.

## 6. 새 메시지를 쓴 뒤 무엇을 갱신해야 할까?

```text
DB: 3개       캐시: 3개
  ↓ 새 메시지 저장
DB: 4개       캐시: 여전히 3개일 수 있음
```

그래서 **저장 → 이전 캐시 무효화 → 목록으로 이동** 순서가 필요하다.

**캐시 무효화**는 “이전 결과를 그대로 쓰면 안 된다”고 알리는 것이다. 물리적으로 모든 캐시를 지우는 작업이라고 생각할 필요는 없다.

### 방법 A. updateTag — 방금 쓴 메시지를 바로 보기

```ts
// v16, 기존 createMessage Server Action 내부
addMessage(message);
updateTag('messages');
redirect('/messages');
```

`messages` 태그의 캐시를 만료시켜 다음 조회가 새 데이터를 기다리게 한다. **이 프로젝트의 메시지 등록에 가장 먼저 선택할 방법이다.**

조회 쪽에는 `tags: ['messages']` 또는 `cacheTag('messages')`가 있어야 한다. `addMessage`는 DB 저장만 하도록 정리한다. 전체 흐름은 7장에서 보여 준다.

`updateTag`는 **Server Action 안에서만** 사용할 수 있다. 지금 `createMessage`가 그 위치다.

### 방법 B. revalidateTag(..., 'max') — 이전 목록을 먼저 보여 주기

```ts
// v16, 비교 학습용
addMessage(message);
revalidateTag('messages', 'max');
redirect('/messages');
```

다음 조회에서 **기존 결과를 먼저 보여 주고 뒤에서 갱신**할 수 있다. 따라서 저장 직후에도 잠깐 3개가 보일 수 있다.

등록 직후 본인 메시지를 확인하는 흐름에는 `updateTag`가 더 잘 맞는다. 기존 목록을 빨리 보여 주는 것을 우선하고 새 내용 반영이 조금 늦어도 괜찮으면 `'max'`를 선택할 수 있다.

항상 정확히 두 번 새로고침해야 한다는 규칙은 없다. 갱신이 끝난 뒤 새 결과를 받는 시점에 따라 달라진다.

프로젝트에 있는 다음 코드는 이전 결과를 사용하지 않도록 즉시 만료하는 방식이다.

```ts
revalidateTag('messages', { expire: 0 });
```

이 함수와 `updateTag`를 “자동 UI 새로고침 여부만 다르다”고 외우지 말자. 여기서는 **Server Action에서 본인 변경을 바로 확인하려면 updateTag**라는 선택 기준부터 기억하면 된다.

### 방법 C. revalidatePath — 특정 화면 갱신하기

```ts
// createMessage Server Action 내부
addMessage(message);
revalidatePath('/messages');
redirect('/messages');
```

태그는 **데이터에 붙인 라벨**, 경로는 **어느 화면을 갱신할지**를 기준으로 한다.

```ts
revalidatePath('/messages', 'layout');
```

`'layout'`을 지정하면 `/messages`의 공통 layout과 그 아래 페이지들을 대상으로 한다. 이 프로젝트에서는 layout에 메시지 개수가 있으므로 차이가 중요하다.

처음부터 모든 갱신 함수를 한꺼번에 호출할 필요는 없다. 메시지 데이터에 태그를 붙이고 등록 후 `updateTag`를 쓰는 흐름부터 익히자.

| 원하는 결과 | 선택 |
|---|---|
| 새 메시지 저장 후 최신 목록 보기 | `updateTag('messages')` — v16 |
| 기존 목록을 먼저 보여 주며 뒤에서 갱신 | `revalidateTag('messages', 'max')` — v16 |
| 특정 페이지 갱신 | `revalidatePath('/messages')` |
| 공통 layout과 아래 페이지들 갱신 | `revalidatePath('/messages', 'layout')` |

`redirect('/messages')`는 **이동**이다. 그 자체가 데이터 캐시를 만료시키지는 않는다. 브라우저 새로고침도 서버 캐시 만료와 다른 작업이다.

## 7. 현재 코드에서 꼭 고칠 점 두 가지

### messages와 msg는 다른 태그다

현재 조회 코드에는 다음 태그가 있다.

```ts
 tags: ['messages']
```

그런데 저장 함수에서는 다른 이름을 사용한다.

```ts
revalidateTag('msg', { expire: 0 });
```

Next.js는 두 이름을 같은 것으로 알아듣지 못한다. **조회와 갱신에 정확히 같은 태그를 사용해야 한다.**

### 캐시 갱신은 DB 저장 다음에 한다

현재 저장 함수는 캐시 무효화를 먼저 호출한다. 다음처럼 역할과 순서를 정리하는 편이 쉽다.

```ts
// lib/messages.tsx — addMessage 교체 예제
export function addMessage(message: string) {
  db.prepare('INSERT INTO messages (text) VALUES (?)').run(message);
}
```

```ts
// app/messages/new/page.tsx — 필요한 import
import { updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { addMessage } from '@/lib/messages';

// 기존 NewMessagePage 안의 createMessage 교체 예제
async function createMessage(formData: FormData) {
  'use server';

  const message = formData.get('message')?.toString().trim() || '';
  if (!message) throw new Error('메시지를 입력해 주세요.');

  addMessage(message);       // 1. 저장
  updateTag('messages');     // 2. 이전 데이터 만료
  redirect('/messages');     // 3. 목록으로 이동
}
```

기존 조회의 `unstable_cache`와 `tags: ['messages']`는 유지한 채 적용할 수 있다. `'use cache'`를 연습할 때도 같은 태그를 붙이면 저장 후 순서는 같다.

### 주석에서 헷갈리기 쉬운 표현

| 표현 | 이렇게 이해하자 |
|---|---|
| React `cache()`로 Data Cache를 만든다 | 이번 렌더링의 중복만 줄인다 |
| `revalidate: false`는 캐시 끄기 | 시간에 따른 갱신을 하지 않는 설정이다 |
| `revalidate: 5`는 5초마다 DB 조회 | 5초 후 접근에서 갱신할 수 있다 |
| `cacheLife`로 캐시를 끈다 | 캐시의 수명을 정한다 |
| v16은 use cache 없으면 항상 동적이다 | 제목 같은 정적 내용은 미리 만들 수 있다 |
| 태그는 브라우저에 등록된다 | 서버 캐시 결과에 붙이는 갱신용 라벨이다 |

현재 실제 조회는 SQLite를 사용한다. 주석의 `localhost:8080/messages`는 별도 Express 서버 예제이고 고정된 배열을 반환한다. **SQLite에 새 메시지를 넣어도 그 Express 응답은 바뀌지 않는다.** 두 예제를 섞어서 테스트하지 않도록 주의하자.

## 8. v14 · v15 · v16은 무엇이 달라졌을까?

네 가지 캐시의 역할을 이해했다면 버전 차이는 다음 정도부터 기억하면 된다.

| 공부한 내용 | v14 | v15 | 현재 프로젝트의 v16 |
|---|---|---|---|
| 같은 렌더링의 동일 GET fetch 중복 제거 | 지원 | 지원 | 지원 |
| DB 중복 조회 줄이기 | React `cache()` | 동일 | 동일 |
| 옵션 없는 fetch의 데이터 재사용 | 기본 캐싱, 예외 있음 | 기본적으로 캐싱하지 않음 | 캐시할 함수에 `use cache`를 표시하는 방식 우선 |
| fetch 데이터를 명시적으로 기억하기 | `force-cache` | `force-cache` | 현재 설정에서는 `use cache` + `cacheLife` 학습 |
| DB 결과를 다음 요청에도 사용하기 | `unstable_cache` | 동일 | 기존 방식 유지 가능, `use cache`도 사용 |
| 페이지 단위 시간 설정 | `export const revalidate` | 동일 | 현재 설정에서는 `cacheLife`로 캐시할 부분의 수명 관리 |
| 요청 시점 렌더링 관련 API | `unstable_noStore` | `connection` 우선 | `connection` 사용 가능 |
| 태그 기반 갱신 | `revalidateTag('messages')` | 동일한 기존 사용법 | 본인 변경 확인은 `updateTag`, 지연 허용은 `revalidateTag(..., 'max')` |
| 경로 기준 갱신 | `revalidatePath` | 동일 | 동일 |
| 브라우저의 페이지 이동 캐시 | 비교적 적극적 재사용 | 일반 page 이동의 기본 재사용 축소 | 현재 캐시 설정과 미리 가져오기 정책을 함께 사용 |

**v16의 모든 프로젝트가 현재 프로젝트와 같은 설정은 아니다.** 이 문서의 v16 예제는 `cacheComponents: true` 기준이다. “export const revalidate는 v16에서 무조건 없어진 기능”이라고 외우면 안 된다.

v14·v15의 저장 후 갱신 예제는 다음과 같다.

```ts
// 해당 버전의 createMessage Server Action 내부
addMessage(message);
revalidateTag('messages');
redirect('/messages');
```

현재 v16.4.6에서는 위 단일 인자 호출이 deprecated, 즉 사용을 중단하도록 안내되는 방식이다. 그대로 복사하지 말고 본인 변경 확인에는 `updateTag('messages')`, 이전 결과를 허용하는 갱신에는 `revalidateTag('messages', 'max')`를 선택한다.

v15부터 fetch를 기본 캐싱하지 않는다는 말은 **Request Memoization이나 정적으로 만든 페이지까지 모두 없어진다는 뜻이 아니다.** 어떤 결과를 기억하는지 나눠 보자.

## 9. 이 프로젝트로 확인해 보기

### 먼저 운영 방식으로 실행한다

터미널에서 다음 두 명령을 순서대로 실행한다.

```bash
pnpm build
pnpm start
```

`build`는 운영용 결과를 만들고 `start`는 그 결과를 실행한다. `pnpm dev`는 개발 편의를 위한 동작이 섞여 캐시 로그가 다르게 보일 수 있다. 같은 포트에 개발 서버가 실행 중이면 먼저 종료한다.

### 실험 1. 이번 렌더링과 다음 요청 구분하기

1. 5장의 `cache()` + `connection()` 예제를 조회 함수로 사용한다.
2. DB 조회 직전에 `console.log`를 넣고 `/messages`를 연다.
3. page와 layout이 같은 데이터를 요청해도 같은 렌더링에서는 중복이 줄어드는지 본다.
4. 새로고침해서 새 서버 렌더링에서는 DB를 다시 읽는지 본다.

이 실험에서는 `unstable_cache`와 `'use cache'`를 빼야 React `cache()`의 역할을 보기 쉽다.

### 실험 2. 저장한 데이터 재사용하기

1. `unstable_cache` 예제로 되돌린다.
2. 여러 번 요청해도 실제 DB 조회 로그가 줄어드는지 본다.
3. 메시지를 추가하고 7장의 `updateTag` 흐름으로 목록과 개수가 바뀌는지 확인한다.

페이지 결과가 미리 만들어졌다면 방문할 때 DB 로그가 없을 수도 있다. **build 로그와 방문 시 로그를 함께 보자.**

### 실험 3. 갱신 방식 비교하기

등록 후 호출을 `updateTag('messages')`에서 `revalidateTag('messages', 'max')`로 바꾸어 본다. 저장 직후 이전 목록이 보일 수 있다는 차이를 관찰한다.

### 예상과 다르면 네 가지만 확인한다

1. SQLite를 읽는가, 주석의 외부 API를 읽는가?
2. 태그 이름이 모두 `messages`로 일치하는가?
3. DB에 저장한 **다음** 캐시를 무효화하는가?
4. 실제 실행 코드인가, 주석 처리된 예제인가?

## 10. 마지막으로 기억할 다섯 문장

1. React `cache()`는 **이번 서버 렌더링의 중복 작업**을 줄인다.
2. `unstable_cache`와 `'use cache'`는 **다음 요청에도 결과를 재사용**하려고 쓴다.
3. Full Route Cache는 **만들어 둔 페이지 결과**, Router Cache는 **브라우저의 이동용 화면 정보**를 기억한다.
4. 새 메시지를 썼다고 이전 캐시가 자동으로 갱신되지는 않는다.
5. 이 프로젝트의 v16 등록 흐름은 **저장 → updateTag('messages') → redirect('/messages')**부터 익히면 된다.

## 참고 문서

현재 버전 설명은 설치된 `node_modules/next/dist/docs/`의 캐싱·마이그레이션·무효화 API 문서에 대조했다.

- [Next.js 캐싱](https://nextjs.org/docs/app/getting-started/caching)
- [Cache Components로 옮기기](https://nextjs.org/docs/app/guides/migrating-to-cache-components)
- [v14 캐싱](https://nextjs.org/docs/14/app/building-your-application/caching)
- [v15 변경 사항](https://nextjs.org/docs/app/guides/upgrading/version-15)
- [updateTag](https://nextjs.org/docs/app/api-reference/functions/updateTag)
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag)
- [revalidatePath](https://nextjs.org/docs/app/api-reference/functions/revalidatePath)

위 실험은 직접 확인하기 위한 절차다. 이번 문서 수정 중 앱 실행이나 버전별 실행 테스트를 수행한 것은 아니다.
