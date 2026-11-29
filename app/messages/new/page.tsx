import { redirect } from 'next/navigation';

import { addMessage } from '@/lib/messages';
import { revalidatePath, revalidateTag, updateTag } from 'next/cache';

/*
[Without fetch]
이 함수는 데이터를 가져오고, 결과를 캐시하며, 라벨을 'messages'로 붙입니다
async function getPosts() {
  Adding a tag in a function other than `fetch`
  'use cache'
  cacheTag('messages') // 👈 라벨 붙이기
  return await db.post.findMany()
}

[With `fetch`]
For instance, let's say we have set `tags` property in `next` in fetch function.
async function getPosts() {
  const response = await fetch('http://localhost:8080/messages', {
    next: {
      This tag is going to be registered in the browser.
      
      tags: ['messages']
    }
  });
}
*/


export default function NewMessagePage() {
  // `server action`
  async function createMessage(formData: FormData) {
    'use server';

    const message = formData.get('message')?.toString() || '';
    // addMessage(message);
    // to deactivate `Full route cache`

    // [revalidatePath]
    //  1) revalidate the component or page.
    //     btw, the value of `page` in the second parameter is default.
    // revalidatePath('/messages');

    // 2) revalidate the component plus it nested components
    // revalidatePath('/messages', 'layout');

    // 3) We can add multiple revalidatePath call in the function.
    // revalidatePath('/something-else', 'layout');

    // [revalidateTag]
    // It takes a tag like 'msg' as an input

    // [TODO]
    // The NextJS will revalidate and throw away any cached data that has this tag.

    // Then need to know where I need to add tab for things below.

    // And re-organize how to break cache in terms of request memoization, data cache, full route cache, and router cache
    
    //
    // Can be used in `router handler` and `server action` [IMPORTANT]
    // revalidateTag('...', 'max')를 호출하면, Next.js는 캐시를 "오래됨(stale)" 으로 표시만 하고,
    // 즉시 새 데이터를 가져오지 않습니다. 진짜로 새 데이터를 가져오는 동작은 다음 요청이 해당 캐시에 접근할 때 발생합니다.

    // 그래서 당신의 시나리오에서는 이렇게 됩니다:
    // 1. 당신이 상품을 추가한 후, revalidateTag가 "오래됨" 표시를 합니다.
    // 2. 당신이 페이지를 새로고침하면, 이 새로고침 요청 자체는 즉시 오래된 9개의 상품을 반환합니다 (그래서 당신이 보는 것은 9개입니다).
    //    Or, when we revisit the shopping item list, it still shows 9 items.
    // 3. 동시에 백그라운드에서 데이터베이스에 가서 10개를 가져오기 시작합니다.
    //    이 과정은 빠를 수도 있고(몇 밀리초), 느릴 수도 있습니다(몇 초) 
    //    — 데이터베이스가 얼마나 빠른지, 쿼리가 얼마나 복잡한지에 달려 있습니다.
    // 4. Now, 백그라운드 새로고침이 완료되 (or revisit the shopping item list again)면, 캐시가 10개로 업데이트됩니다.
    //    당신이 다시 한 번 새로고침해야만 비로소 10개를 볼 수 있습니다. 또는 다른 방문자가 그때 페이지에 접근해야 10개를 볼 수 있습니다. 

    // 'max'의 목적은 사용자를 기다리게 하지 않는 것입니다.
    // 공식 문서에서 'max'는 "1년의 창"으로 설명되며, 오래된 콘텐츠를 제공할 수 있는 시간이 충분히 길어서,
    // 재검증 중인 요청이 항상 즉시 오래된 콘텐츠를 반환하고 절대 차단되지 않습니다.
    // 대가는 바로 당신이 방금 겪은 것입니다: 데이터베이스가 이미 업데이트되었더라도, 당신의 이 새로고침은 이전 데이터를 받게 됩니다.
    
    // 'max'는 딱 이런 곳에만 (where it should be implemented)
    // 관리자가 상품 설명 수정 → 방문자는 잠깐 옛 설명 봄 → 백그라운드 업데이트 → 다음 방문 때 새 설명
    // 블로그 글 발행 → 목록에 잠깐 늦게 반영 → 괜찮음

    // "아무도 지금 당장 이 업데이트를 볼 필요가 없는" 콘텐츠
    // revalidateTag('messages', 'max')
    
    // Can be used in `server action` and `route handler` [IMPORTANT]
    // In `route handler` environment, it can be used as a same role of `updateTag` in `server action`.
    // However, `updateTag` can't be implemented in `route handler`.
    // 정확한 비교
	  //                    updateTag(tag)	                 revalidateTag(tag, { expire: 0 })
    // 사용 가능한 위치	         ✅ Server Action만	              ✅ Server Action + Route Handler
    // 캐시 즉시 만료	          ✅	                               ✅
    // 다음 요청 차단 대기	     ✅                                ✅
    // 오래된 데이터 제공 안 함	  ✅	                               ✅
    // 자동 UI 새로고침	        ✅ 현재 라우트 자동 재렌더링	          ❌ Server Action에서 사용하더라도 자동 재렌더링 안 함

    // 마지막 줄이 중요합니다
    // { expire: 0 }을 Server Action에서 사용하더라도, updateTag처럼 "현재 페이지를 자동으로 다시 렌더링하여 사용자가 즉시 결과를 보게 하는" 효과가 없습니다.
    // 캐시만 지워지고, 사용자는 수동으로 새로고침해야 최신 데이터를 볼 수 있습니다.
    // 따라서 선택 기준은 다음과 같습니다:
    //     사용자가 자신의 변경 사항을 즉시 확인해야 하는 경우 → updateTag (Server Action에서, 자동 새로고침)
    //     Webhook / 외부 시스템 알림, 캐시를 즉시 무효화해야 하지만 UI 자동 새로고침은 필요 없는 경우 → revalidateTag(tag, { expire: 0 }) (Route Handler에서)
    // 동작 원리는 같지만, 사용 시나리오가 다릅니다.

    // revalidateTag('messages', {
    //   expire: 0,
    // })

    // [updateTag]
    // update immediately
    // used only in `server` action! [IMPORTANT!]
    // must have the same tag, messages in `GET` HTTP request.
    // updateTag('messages')

    // ---------------------------- Using inside NextJS Server ------------------
    addMessage(message);

    // ----------------------------------------------
    redirect('/messages');
  }

  return (
    <>
      <h2>New Message</h2>
      <form action={createMessage}>
        <p className="form-control">
          <label htmlFor="message">Your Message</label>
          <textarea id="message" name="message" required rows={5} />
        </p>

        <p className="form-actions">
          <button type="submit">Send</button>
        </p>
      </form>
    </>
  );
}
