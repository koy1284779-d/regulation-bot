// 규정봇 첫 화면: 제목과 채팅 화면
import ChatBox from "./ChatBox";

export default function Home() {
  return (
    <main className="mx-auto flex h-dvh w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">규정봇</h1>
        <p className="text-sm text-zinc-500">
          휴가·복리후생 규정을 근거로 답하고, 근거 조항을 함께 알려 드려요.
        </p>
      </header>
      <ChatBox />
    </main>
  );
}
