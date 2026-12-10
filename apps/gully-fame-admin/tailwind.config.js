// Gully Fame admin theme: a calm, cool-neutral dark UI with the brand's #EC9A15 orange as the
// only accent. Pages were first written with light-theme utilities (bg-white, text-gray-900,
// bg-red-50...), so those scales are remapped here: gray is inverted (900 = brightest text,
// 50 = a raised surface) and the status colours become translucent tints that read on dark.
const tint = (rgb) => ({
  50: `rgba(${rgb}, 0.08)`,
  100: `rgba(${rgb}, 0.14)`,
  200: `rgba(${rgb}, 0.28)`,
  300: `rgba(${rgb}, 0.42)`,
  400: `rgb(${rgb})`,
  500: `rgb(${rgb})`,
  // Solid fills for buttons written as bg-red-600 / hover:bg-red-700 (text is in globals.css).
  600: `rgba(${rgb}, 0.85)`,
  700: `rgb(${rgb})`,
  800: `rgb(${rgb})`,
  900: `rgb(${rgb})`,
});

module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        app: {
          bg: '#090B10',
          sidebar: '#0B0E14',
          surface: '#11141B',
          raised: '#171B24',
          hover: '#1D222D',
          border: '#20262F',
          strong: '#2C3340',
          brown: '#3C2610',
        },
        primary: {
          50: 'rgba(236, 154, 21, 0.08)',
          100: 'rgba(236, 154, 21, 0.14)',
          200: 'rgba(236, 154, 21, 0.28)',
          300: '#7A4E18',
          400: '#F6B547',
          500: '#EC9A15',
          600: '#EC9A15',
          700: '#D98A0F',
          800: '#B8720F',
          900: '#985A0C',
        },
        gray: {
          50: '#191D26',
          100: '#1F2430',
          200: '#2A3140',
          300: '#384152',
          400: '#6B7385',
          500: '#8B93A3',
          600: '#A6ADBB',
          700: '#C3C8D2',
          800: '#E1E4EA',
          900: '#F4F5F8',
        },
        red: tint('248, 113, 113'),
        green: tint('52, 211, 153'),
        blue: tint('96, 165, 250'),
        yellow: tint('250, 204, 21'),
        purple: tint('192, 132, 252'),
        orange: tint('251, 146, 60'),
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 1px 2px 0 rgba(0,0,0,0.35), 0 8px 24px -12px rgba(0,0,0,0.5)',
        'card-hover': '0 1px 0 0 rgba(255,255,255,0.06) inset, 0 2px 4px 0 rgba(0,0,0,0.35), 0 16px 32px -14px rgba(0,0,0,0.65)',
        pop: '0 24px 64px -12px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.06)',
        glow: '0 0 0 3px rgba(236, 154, 21, 0.25)',
        'glow-lg': '0 8px 28px -6px rgba(236, 154, 21, 0.45)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
      keyframes: {
        'fade-in': { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        'scale-in': { from: { opacity: 0, transform: 'scale(0.97) translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'scale-in': 'scale-in 200ms cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
    },
  },
  plugins: [],
};
