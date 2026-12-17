/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        iroha: ['Irohamaru', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP', 'serif'],
        ui: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'PingFang SC', 'Hiragino Sans', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
