/** Every tab once: its address, icon and the colours of its sky. The side panel and the headers both read this. */

export const TAB_GROUPS = ['Macro', 'Markets', 'Bitcoin', 'Tools'] as const
export type TabGroup = (typeof TAB_GROUPS)[number]

export interface TabLook {
  id: string
  href: string
  label: string
  /** Home stands on its own above the groups. */
  group?: TabGroup
  /** Light colour for the icon, the glow and the panel behind it. */
  accent: string
  sky: { top: string; mid: string; horizon: string }
  icon: React.ReactNode
}

/** Two-tone icons: a soft body, with the telling part drawn bright. */
const Body = ({ d }: { d: string }) => <path d={d} fill="currentColor" opacity="0.32" />
const Stroke = ({ d }: { d: string }) => <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

export const TABS: TabLook[] = [
  {
    id: 'home', href: '/', label: 'Home', accent: '#ffc27a',
    sky: { top: '#141d44', mid: '#33406f', horizon: '#c08a72' },
    icon: (<><Body d="M2 17 7.5 9l4 5 3-3.5L18 17z" /><Stroke d="M2 17 7.5 9l4 5 3-3.5L18 17" /><circle cx="14.5" cy="5" r="2.3" fill="currentColor" /></>),
  },
  {
    id: 'economic', href: '/global/economic', label: 'Economic', group: 'Macro', accent: '#ff9f73',
    sky: { top: '#1c1034', mid: '#6a2743', horizon: '#ea8450' },
    icon: (<><Body d="M3 17V9l5 3V9l5 3V4h4v13z" /><Stroke d="M3 17V9l5 3V9l5 3V4h4v13zM7 15h.01M11 15h.01" /></>),
  },
  {
    id: 'rates', href: '/global/rates', label: 'Rates', group: 'Macro', accent: '#b9a6ff',
    sky: { top: '#130f36', mid: '#40308c', horizon: '#b58be0' },
    icon: (<><Body d="M2 17v-3h4v-4h4V6h4V3h4v14z" /><Stroke d="M2 14h4v-4h4V6h4V3h4" /></>),
  },
  {
    id: 'liquidity', href: '/global/liquidity', label: 'Liquidity', group: 'Macro', accent: '#7fb0ff',
    sky: { top: '#08143e', mid: '#1c45a8', horizon: '#7fb4ff' },
    icon: (<><Body d="M2 11c2.7-2.5 5.3-2.5 8 0s5.3 2.5 8 0v6H2z" /><Stroke d="M2 11c2.7-2.5 5.3-2.5 8 0s5.3 2.5 8 0M2 6c2.7-2.5 5.3-2.5 8 0s5.3 2.5 8 0" /></>),
  },
  {
    id: 'commodities', href: '/global/commodities', label: 'Commodities', group: 'Markets', accent: '#ffcb6b',
    sky: { top: '#1c1526', mid: '#6b431c', horizon: '#f0b254' },
    icon: (<><Body d="M2 16l2-5h5l2 5zM11 16l2-5h3l2 5zM6 9l2-5h5l2 5z" /><Stroke d="M2 16l1.8-5h4.4l1.8 5zM10 16l1.8-5h4.4l1.8 5zM6 9l1.8-5h4.4L14 9z" /></>),
  },
  {
    id: 'equities', href: '/global/equities', label: 'Equities', group: 'Markets', accent: '#63e6c8',
    sky: { top: '#082234', mid: '#0f5f68', horizon: '#8fe0c0' },
    icon: (<><Body d="M3 11h3v6H3zM8.5 8h3v9h-3zM14 4h3v13h-3z" /><Stroke d="M2.5 8.5 8 4.5l3 2 6-4.5" /></>),
  },
  {
    id: 'forex', href: '/global/forex', label: 'Forex', group: 'Markets', accent: '#7fd4ff',
    sky: { top: '#0a1c40', mid: '#1f5a94', horizon: '#a8e0f0' },
    icon: (<><circle cx="7.5" cy="8" r="5.5" fill="currentColor" opacity="0.32" /><circle cx="12.5" cy="12" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><Stroke d="M12.5 9.5v5M10.5 12h4" /></>),
  },
  {
    id: 'overview', href: '/bitcoin', label: 'Overview', group: 'Bitcoin', accent: '#ffb14d',
    sky: { top: '#1e1126', mid: '#7a3519', horizon: '#ffae45' },
    icon: (<><circle cx="10" cy="10" r="8" fill="currentColor" opacity="0.32" /><Stroke d="M7.5 6h3.8a2 2 0 0 1 0 4H7.5zM7.5 10h4.3a2 2 0 0 1 0 4H7.5zM9.5 4.5V6M9.5 14v1.5" /></>),
  },
  {
    id: 'technical', href: '/bitcoin/technical', label: 'Technical', group: 'Bitcoin', accent: '#9fb0ff',
    sky: { top: '#0f123c', mid: '#3440a4', horizon: '#9fa8ff' },
    icon: (<><Body d="M3 7h3v7H3zM8.5 4h3v7h-3zM14 8h3v6h-3z" /><Stroke d="M4.5 4v3M4.5 14v3M10 2v2M10 11v5M15.5 5v3M15.5 14v2M3 7h3v7H3zM8.5 4h3v7h-3zM14 8h3v6h-3z" /></>),
  },
  {
    id: 'fundamental', href: '/bitcoin/fundamental', label: 'Fundamental', group: 'Bitcoin', accent: '#f59ac6',
    sky: { top: '#1b1034', mid: '#702c74', horizon: '#f29ab8' },
    icon: (<><Body d="M2 14a8 8 0 0 1 16 0z" /><Stroke d="M2 14a8 8 0 0 1 16 0M10 14l3.5-4.5M2 17h16" /></>),
  },
  {
    id: 'on-chain', href: '/bitcoin/on-chain', label: 'On-chain', group: 'Bitcoin', accent: '#5fdce4',
    sky: { top: '#061d30', mid: '#0f5f74', horizon: '#7fe8e0' },
    icon: (<><Body d="M7 3.5 11 6v4.5L7 13l-4-2.5V6zM13 8l4 2.3v4.4L13 17l-4-2.3v-4.4z" /><Stroke d="M7 3l4 2.3v4.4L7 12 3 9.7V5.3zM13 8.2l4 2.3v4.3L13 17l-4-2.2v-4.3" /></>),
  },
  {
    id: 'market-cap', href: '/bitcoin/market-cap', label: 'Market cap', group: 'Bitcoin', accent: '#f2c48d',
    sky: { top: '#17102c', mid: '#54407c', horizon: '#f0c08a' },
    icon: (<><Body d="M2 3h9v14H2z" /><Stroke d="M2 3h9v14H2zM13 3h5v7h-5zM13 12.5h5V17h-5z" /></>),
  },
  {
    id: 'regulation', href: '/bitcoin/regulation', label: 'Regulation', group: 'Bitcoin', accent: '#b6e08f',
    sky: { top: '#0a1c2e', mid: '#2a6254', horizon: '#c8e09a' },
    icon: (<><Body d="M1.5 11 4.5 5l3 6a3 3 0 0 1-6 0zM12.5 11l3-6 3 6a3 3 0 0 1-6 0z" /><Stroke d="M10 3v14M6 17h8M4.5 5h11M1.5 11l3-6 3 6a3 3 0 0 1-6 0zM12.5 11l3-6 3 6a3 3 0 0 1-6 0z" /></>),
  },
  {
    id: 'cagr', href: '/bitcoin/cagr', label: 'CAGR', group: 'Tools', accent: '#ffd58f',
    sky: { top: '#0c1a36', mid: '#265f82', horizon: '#ffd08a' },
    icon: (<><Body d="M2 17c7 0 12-4 15-13v13z" /><Stroke d="M2 17c7 0 12-4 15-13M13 4.5 17 4l1 4" /></>),
  },
  {
    id: 'kelly', href: '/bitcoin/kelly', label: 'Kelly criterion', group: 'Tools', accent: '#ffa3b8',
    sky: { top: '#1b1036', mid: '#512f84', horizon: '#ff9ab0' },
    icon: (<><path d="M10 10V2a8 8 0 0 1 7.6 10.5z" fill="currentColor" opacity="0.4" /><Stroke d="M10 10V2a8 8 0 1 0 7.6 10.5zM10 10l7.6 2.5" /></>),
  },
]

export const tabById = (id: string) => TABS.find((t) => t.id === id)!

/** The tab an address belongs to: the longest match wins. */
export const tabFor = (path: string) =>
  [...TABS].sort((a, b) => b.href.length - a.href.length).find((t) => (t.href === '/' ? path === '/' : path === t.href || path.startsWith(`${t.href}/`))) ?? TABS[0]
