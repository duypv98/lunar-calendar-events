import "@/styles/globals.css";
import "@/styles/_global.scss";
import { SessionProvider } from "next-auth/react";
import type { AppProps } from 'next/app';
import { Nunito } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";

const nunito = Nunito({ subsets: ["vietnamese"] });

export default function App({ Component, pageProps }: AppProps) {
  return <SessionProvider session={pageProps.session}>
    <main className={nunito.className}>
      <Component {...pageProps} />
      <Toaster position="top-right" />
    </main>
  </SessionProvider>
}