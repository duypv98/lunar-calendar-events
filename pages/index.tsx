import Header from "@/components/Header";
import LoadingPage from "@/components/LoadingPage";
import LoginForm from "@/components/LoginForm";
import MainCalendar from "@/components/MainCalendar";
import { useSession } from "next-auth/react";

export default function Page() {
  const { data: session, status } = useSession();
  const isLoggedIn = !!session?.user;

  const renderView = () => {
    if (status === "loading") {
      return <LoadingPage />;
    }
    if (!isLoggedIn) return <LoginForm />;
    return <section className="min-h-svh bg-[#1b1e2b] text-white flex flex-col">
      <Header />
      <div className="flex-1 flex gap-6 min-h-0 p-4 sm:p-6 *:flex-1 *:min-w-0">
        <MainCalendar />
      </div>
    </section>;
  }

  return <>
    {renderView()}
  </>
}