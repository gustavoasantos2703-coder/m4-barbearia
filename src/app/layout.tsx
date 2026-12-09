import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'M4 Barbearia — Agendamento online',
  description: 'M4 Barbearia: corte, barba e acabamento com precisão. Agende seu horário online.',
  icons: { icon: '/logo.png' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
