/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        p0: '#ef4444', // red-500
        p1: '#f97316', // orange-500
        p2: '#eab308', // yellow-500
        p3: '#22c55e', // green-500
      },
    },
  },
  plugins: [],
}
