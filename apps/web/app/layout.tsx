import "./style.css";
export const metadata = { title: "UNO Games" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{document.documentElement.dataset.theme=localStorage.getItem("barva-theme")||(matchMedia("(prefers-color-scheme:light)").matches?"light":"dark")}catch{}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
