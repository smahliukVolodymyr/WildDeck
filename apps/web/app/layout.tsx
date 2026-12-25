import "./style.css";
export const metadata = { title: "Барва • Карткова гра" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
