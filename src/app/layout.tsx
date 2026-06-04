import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
    title: 'Token 余量查询',
    description: '查询剩余额度、今日用量和今日明细'
};

export default function RootLayout({
    children
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang='zh-CN'>
            <body>{children}</body>
        </html>
    );
}
