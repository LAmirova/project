/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
        extend: {
      colors: {
        // можно добавить кастомные цвета для тёмной темы
      },
  },
  plugins: [
    require('tailwind-scrollbar-hide'), // 👈 ДОБАВЬТЕ ЭТУ СТРОКУ
  ],
}
}