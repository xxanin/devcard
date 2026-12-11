import type { Metadata } from "next";

const TITLE = "Artem Kravchenko";
const DESCRIPTION = "Artem Kravchenko, full-stack TypeScript engineer in Poznań. Links, projects and CV.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website" },
};

const RETURNING = `try{if(localStorage.getItem("devcard-space")==="1")document.documentElement.classList.add("returning")}catch(e){}`;
const HIDE = `html.returning{background:#020504}html.returning body>*{visibility:hidden}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: RETURNING }} />
        <style dangerouslySetInnerHTML={{ __html: HIDE }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
