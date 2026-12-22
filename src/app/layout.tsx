import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Living Village', description: 'A living fantasy village simulation' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
