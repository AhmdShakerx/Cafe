/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        oat: '#F8F5F0',
        linen: '#EFEAE1',
        espresso: {
          DEFAULT: '#2C1E16',
          light: '#3D2B20',
          deep: '#1E140E',
        },
        walnut: '#6B574B',
        caramel: {
          DEFAULT: '#C06C3E',
          dark: '#A6582E',
          soft: '#F5E6DC',
        },
        sage: {
          DEFAULT: '#4A6B53',
          soft: '#E4EDE6',
          dark: '#385340',
        },
      },
      fontFamily: {
        arabic: ['"Cairo"', '"Tajawal"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Cormorant Garamond"', '"Cairo"', 'Georgia', 'serif'],
        num: ['"Plus Jakarta Sans"', '"Cairo"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 30px -12px rgba(44, 30, 22, 0.08), 0 2px 6px -1px rgba(44, 30, 22, 0.03)',
        wallet: '0 22px 45px -16px rgba(44, 30, 22, 0.34), 0 4px 12px -2px rgba(44, 30, 22, 0.14)',
        float: '0 14px 34px -8px rgba(44, 30, 22, 0.22)',
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '22px',
        '4xl': '24px',
      },
    },
  },
  plugins: [],
};
