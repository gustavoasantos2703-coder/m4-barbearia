import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sua Barbearia — Agendamento online',
  description: 'Sua Barbearia: corte, barba e acabamento com precisão. Agende seu horário online. Site de exemplo da GS Sites.',
  icons: { icon: '/logo.png' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
