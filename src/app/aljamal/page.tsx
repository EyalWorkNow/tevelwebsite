/* eslint-disable @next/next/no-img-element -- static SVG artwork, nothing for next/image to optimize */
import type { Metadata, Viewport } from "next";
import { Heebo, Rubik } from "next/font/google";
import s from "./page.module.css";

const heebo = Heebo({ subsets: ["hebrew"], weight: "900" });
const rubik = Rubik({ subsets: ["latin"], weight: "600" });

const title = "Al-Jamal — הורדת האפליקציה";
export const metadata: Metadata = {
  title: { absolute: title },
  description: "הירשמו היום ותקבלו 10 ימים מתנה! הורידו את Al-Jamal לאנדרואיד ולאייפון.",
  alternates: { canonical: "/aljamal" },
  openGraph: { title, url: "/aljamal" },
};

// Colors the phone browser's bars like the page.
export const viewport: Viewport = { themeColor: "#2e2f35" };

const stores = [
  { name: "Android", icon: "android", cls: s.android, href: "https://play.google.com/store/apps/details?id=com.aljamal.app" },
  { name: "Apple", icon: "apple", cls: s.apple, href: "https://apps.apple.com/il/app/al-jamal/id6768036686" },
];

export default function AlJamal() {
  return (
    <div className={s.page}>
      <style>{"html,body{background:#2e2f35}"}</style>
      <div className={s.stage}>
        <img className={s.phone} src="/aljamal/phone.webp" alt="" />
        <div className={s.logos} dir="ltr">
          <img className={s.kalimo} src="/aljamal/kalimo.svg" alt="Kalimo" />
          <img className={s.tevel} src="/aljamal/tevel.svg" alt="Tevel" />
        </div>
        <h1 className={`${s.title} ${heebo.className}`} aria-label="הירשמו היום ותקבלו 10 ימים מתנה!">
          <span aria-hidden className={s.line1}>הי<b>ר</b>ש<b>מ</b>ו ה<b>י</b>ום ותקבלו</span>
          <span aria-hidden className={s.line2}>10 ימים מתנה !</span>
        </h1>
        {stores.map((st) => (
          <a key={st.name} className={`${s.store} ${st.cls} ${rubik.className}`} href={st.href} aria-label={`הורדה ל-${st.name}`}>
            <img src={`/aljamal/${st.icon}.svg`} alt="" />
            <span>{st.name}</span>
          </a>
        ))}
        <img className={s.camel} src="/aljamal/camel.webp" alt="" />
      </div>
    </div>
  );
}
