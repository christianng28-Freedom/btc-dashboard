import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { QueryProvider } from '@/providers/QueryProvider'
import { ThemeProvider } from '@/providers/ThemeProvider'
import { WebSocketProvider } from '@/providers/WebSocketProvider'
import { NotificationProvider } from '@/providers/NotificationProvider'
import { display } from '@/components/home/fonts'
import { Shell } from '@/components/layout/Shell'
import { RegisterSW } from '@/components/layout/RegisterSW'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  // Nothing on the main tabs is set in it, so it loads only where it is used
  preload: false,
})

export const metadata: Metadata = {
  title: 'Investment Command Centre',
  description: 'Multi-asset investment analytics dashboard',
  // Metadata URLs are not auto-prefixed by basePath — keep in sync with next.config.ts
  manifest: '/demo/dashboard/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Command',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    // Raise the number when the drawing changes: browsers hold on to tab icons for weeks
    icon: [
      { url: '/demo/dashboard/icon-48.png?v=2', sizes: '48x48', type: 'image/png' },
      { url: '/demo/dashboard/icon.svg?v=2', sizes: 'any', type: 'image/svg+xml' },
    ],
    apple: [
      { url: '/demo/dashboard/apple-touch-icon.png?v=2', sizes: '180x180', type: 'image/png' },
    ],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  viewportFit: 'cover',
  themeColor: '#0c1424',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} ${display.variable}`}>
      <body className="bg-page text-ink min-h-screen">
        <RegisterSW />
        <QueryProvider>
          <ThemeProvider>
            <WebSocketProvider>
              <NotificationProvider>
                <Shell>{children}</Shell>
              </NotificationProvider>
            </WebSocketProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  )
}
