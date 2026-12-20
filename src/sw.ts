/// <reference lib="webworker" />
/** Service worker: guarda la app para abrirla con mala señal y atiende Compartir de Android. */
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { dejarEnBandeja } from './datos/db';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: { url: string; revision: string | null }[] };

void self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

/** GitHub Pages no acepta POST: lo compartido se recibe acá, se deja en la bandeja y se abre la app. */
async function recibir(pedido: Request): Promise<Response> {
  const inicio = new URL('./', self.registration.scope).href;
  try {
    const datos = await pedido.formData();
    const campo = (n: string) => {
      const v = datos.get(n);
      return typeof v === 'string' ? v : '';
    };
    await dejarEnBandeja({
      id: crypto.randomUUID(),
      titulo: campo('title'),
      texto: campo('text'),
      url: campo('url'),
      hora: Date.now(),
    });
    return Response.redirect(`${inicio}#/compartido`, 303);
  } catch (e) {
    console.error('No se pudo recibir lo compartido', e);
    return Response.redirect(`${inicio}#/pegar`, 303);
  }
}

self.addEventListener('fetch', (evento) => {
  if (evento.request.method === 'POST' && new URL(evento.request.url).pathname.endsWith('/compartir')) {
    evento.respondWith(recibir(evento.request));
  }
});

precacheAndRoute(self.__WB_MANIFEST);
