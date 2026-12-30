export const THEME = {
    bg:      '#0A0A12',   // Deep void — richer than before
    surface: '#13131F',   // Elevated card backgrounds
    surfaceHigh: '#1C1C2E', // Doubly elevated (modals, tooltips)
    primary: '#7C5CFC',   // ScoopCast indigo-purple (fills)
    primaryText: '#A08BFF', // Same hue, light enough to read as text on dark
    accent:  '#FC5CA0',   // Hot pink — energy & CTAs
    gold:    '#FFD166',   // Pro badge / award gold
    text:    '#F0F0FF',   // Slightly warm white
    subText: '#9696AE',   // Muted secondary text (WCAG AA on bg and surface)
    danger:  '#FF4D6D',   // Destructive actions
    success: '#06D6A0',   // Confirmation / synced states
    border:  '#26263A',   // Subtle card borders
};

// The tab bar floats over the screens, so each screen leaves this much room.
export const TAB_BAR_HEIGHT = 64;
export const tabBarBottom = (insetBottom) => Math.max(insetBottom, 12) + 8;
export const tabBarSpace = (insetBottom) => tabBarBottom(insetBottom) + TAB_BAR_HEIGHT + 16;
