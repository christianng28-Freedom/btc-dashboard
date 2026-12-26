import { Archivo } from 'next/font/google'

/** Headline and big-number face. The width axis lets it run slightly wide. */
export const display = Archivo({ subsets: ['latin'], axes: ['wdth'], display: 'swap', variable: '--font-display' })
