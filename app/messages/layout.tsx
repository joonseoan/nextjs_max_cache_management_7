import { getMessages, MessageDataProps } from "@/lib/messages";
import { ReactNode, Suspense } from "react";

async function MessageCount() {
  // [Using external backend]
  // const response = await fetch('http://localhost:8080/messages', {
    // headers: {
    //   'X-ID': 'layout',
    // },
    // cache: 'force-cache',
  // });
  // const messages = await response.json();

  // [Using internal backend]
  // In production mode, it is cached.
  const messages = await getMessages() as MessageDataProps[];
  const totalMessages = messages.length;

  return <p>{totalMessages} messages found</p>;
}

export default async function MessagesLayout(
  { children }: { children: ReactNode },
) {

  return (
    <>
      <h1>Important Messages</h1>
      <Suspense fallback={<p>Message count is loading..</p>}>
        <MessageCount />
      </Suspense>
      <hr />
      {children}
    </>
  );
}
