# Next.js 16 캐싱: `use cache` vs `unstable_cache` 완전 정리

## 1. 출발점: 왜 두 API의 결과가 다른가

질문에서 제시한 두 코드는 겉보기에는 같은 일을 하지만, 캐시의 **저장 위치와 지속 범위**가 다릅니다.

```ts
// A: unstable_cache
export const getMessages = unstable_cache(
  cache(async function getMessages() {
    console.log('Fetching messages from db');
    return db.prepare('SELECT * FROM messages').all();
  }), ['messages']
);

// B: use cache
export const getMessages = cache(async function getMessages() {
  'use cache';
  cacheTag('messages');
  console.log('Fetching messages from db');
  return db.prepare('SELECT * FROM messages').all();
});
```

- `unstable_cache`는 Next.js의 **Data Cache**를 사용합니다. 이 캐시는 요청 간, 그리고 **배포 간**에도 지속됩니다.
- `use cache`는 기본적으로 **인메모리 LRU 캐시**를 사용합니다. 이 캐시는 같은 프로세스(인스턴스) 안에서만 유지됩니다.

따라서 "캐시된 데이터를 쓰니 DB 요청을 보내면 안 되는 것 아닌가"라는 기대는 `unstable_cache`에서는 맞지만, `use cache`의 기본 동작에서는 환경에 따라 틀릴 수 있습니다.

---

## 2. 핵심 개념 두 가지

### 2.1 "배포 간 캐시 지속성"이란

**코드를 수정하고 새 버전을 배포한 뒤에도, 이전에 캐시된 데이터를 계속 사용할 수 있는지**를 뜻합니다.

- `unstable_cache`: 가능. 새 배포 후에도 이전 캐시가 유효합니다.
- `use cache`: 불가능. 캐시 키에 **빌드 ID(deploymentId)** 가 포함되어 있어, 새 버전을 배포하면 이전 캐시가 자동으로 무효화됩니다.

Next.js 공식 문서도 이 점을 명시합니다: **"배포 간에 지속되어야 하는 non-fetch 데이터의 경우 `unstable_cache`를 계속 사용하세요."**

### 2.2 "빌드 시점"이란

**`next build` 명령이 실행되는 그 시점**입니다. 사용자가 페이지를 방문하는 시점이 아닙니다.

- Next.js는 빌드할 때 페이지의 정적 부분을 미리 HTML로 생성합니다. 이때 `use cache`가 표시된 함수(예: DB 쿼리)도 빌드 시점에 실행되고, 그 결과가 정적 HTML에 직접 포함됩니다.
- 사용자가 방문할 때 이 부분은 이미 완성되어 있으므로 DB를 다시 조회하지 않습니다.
- 이 **빌드 시점 캐싱은 서버리스에서도 정상 작동합니다.** 이미 완성된 정적 결과물이 배포되기 때문이며, 런타임 인스턴스 간 메모리 공유와는 무관합니다.

즉, `use cache`가 서버리스에서 "실패"하는 것은 **런타임에 동적으로 실행되는 요청 간 캐시**이며, 빌드 시점에 미리 생성된 정적 부분은 영향을 받지 않습니다.

---

## 3. 환경별 동작 비교

| 상황 | `unstable_cache` | `use cache` (기본 인메모리) | `use cache: remote` |
|---|---|---|---|
| 빌드 시점 정적 생성 | 지원 | 지원 | 지원 |
| 로컬/자체 호스팅, 요청 간 캐시 재사용 | 지원 (Data Cache) | 지원 (메모리 캐시가 프로세스에 남음) | 지원 (원격 캐시) |
| 서버리스, 요청 간 캐시 재사용 | **지원** (Data Cache) | **일반적으로 불가** (인스턴스마다 메모리 캐시가 따로 존재) | 지원 (플랫폼의 원격 캐시 핸들러 필요) |
| 배포 간 캐시 지속 | **지원** | **불가** (빌드 ID로 무효화) | **불가** (빌드 ID로 무효화) |
| 개발 모드(`next dev`) | 캐시 유지, HMR 영향 없음 | 코드 수정 시 무효화됨 | 코드 수정 시 무효화됨 |

---

## 4. 그렇다면 Next.js 16은 왜 `use cache`를 권장하는가

"모든 환경에서 `unstable_cache`보다 낫다"는 뜻이 아닙니다. **캐싱 모델의 철학이 바뀌었기** 때문입니다.

1. **암묵적 캐싱 → 명시적 캐싱**
   - Next.js 16의 철학: 아무것도 기본적으로 캐시되지 않으며, 캐시하려면 `'use cache'`를 명시적으로 작성해야 합니다.
   - `unstable_cache`는 함수를 래핑하는 방식이지만, `use cache`는 지시어로 함수나 컴포넌트에 직접 표시하여 의도가 더 명확합니다.
   - 공식 문서: "대부분의 사용 사례에서 `use cache`가 Next.js 16에서 `unstable_cache`를 대체합니다."

2. **`cacheLife`와 `cacheTag`로 더 세밀한 제어**
   - `use cache`는 `cacheLife()`(캐시 수명 주기)와 `cacheTag()`(무효화 태그)를 함께 사용하여, `unstable_cache`의 `revalidate`/`tags` 옵션보다 더 세밀하게 제어할 수 있습니다.

3. **서버리스 한계에 대한 대안 제시**
   - `use cache: remote`: 플랫폼이 제공하는 전용 캐시 핸들러(예: Redis, KV)를 사용하여 서버리스 인스턴스 간 캐시 공유 문제를 해결합니다.
   - 단, 네트워크 왕복이 필요하고 플랫폼에서 비용을 부과할 수 있습니다.

---

## 5. 서버리스 환경에서의 선택 가이드

| 요구 사항 | 권장 솔루션 |
|---|---|
| 서버리스에서 요청 간 캐시 지속성이 필요 | `use cache: remote` (플랫폼이 원격 캐시 핸들러 지원 필요) 또는 `unstable_cache` 유지 |
| 배포 간 캐시 지속성이 필요 | **`unstable_cache` 사용** (공식 문서에서 명시) |
| 빌드 시점 정적 셸 생성 | `use cache`의 빌드 시점 캐싱은 서버리스에서도 정상 작동 |
| 개발 모드에서 DB 부하 감소 | `unstable_cache`가 더 안정적 (HMR에 영향받지 않음) |

---

## 6. 결론

- **서버리스에서 `use cache`의 런타임 캐시가 실패하는 것은 사실이며, 이는 설계상의 동작입니다.**
- **v16이 `use cache`를 권장하는 이유는 전체 캐싱 모델을 "명시적이고 제어 가능한" 방향으로 재구축하려는 것이지, 모든 배포 환경에서 `unstable_cache`보다 우수하다고 주장하는 것이 아닙니다.**
- **배포 간 지속성이 필요하면 `unstable_cache`, 서버리스에서 런타임 캐시 지속성이 필요하면 `use cache: remote` 또는 `unstable_cache`, 빌드 시점 정적 생성은 `use cache`도 정상 작동합니다.**
- **개발 모드(`pnpm run dev`)에서 `use cache`가 매번 DB를 조회하는 것은 정상입니다.** 코드 수정 시 캐시가 무효화되는 개발 환경의 의도된 동작이며, 프로덕션 빌드(`next build && next start`)에서 실제 동작을 확인해야 합니다.

