import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Tesorería La Ceiba',
    short_name: 'Tesorería',
    description: 'Tesorería de La Ceiba, Iglesia Centro Cristiano',
    start_url: '/',
    display: 'standalone',
    background_color: '#f4f6f7',
    theme_color: '#11324a',
    lang: 'es-CO',
    icons: [
      { src: '/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
