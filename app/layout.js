import "./globals.css";

export const metadata = {
  title: "SETLOG",
  description: "Personal workout and body-weight tracker",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
