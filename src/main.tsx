import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Avisos } from './avisos';
import { iniciarListas } from './datos/listas';
import { iniciar } from './datos/repositorio';
import { escucharInstalacion } from './instalar';
import { iniciarNube } from './nube/cuenta';
import { Lectura } from './lectura/Lectura';
import { Acordes } from './pantallas/Acordes';
import { Ajustes, useTema } from './pantallas/Ajustes';
import { Editar } from './pantallas/Editar';
import { Inicio } from './pantallas/Inicio';
import { Listas, UnaLista } from './pantallas/Listas';
import { Compartido, Papelera, PegarAMano, Todas } from './pantallas/Simples';
import { Tanda } from './pantallas/Tanda';
import { useRuta } from './ruta';
import './estilos.css';

function Pantalla() {
  const [, nombre = '', id = '', lista = ''] = useRuta().split('/');
  switch (nombre) {
    case 'c':
      return <Lectura key={id} id={id} idLista={lista} />;
    case 'listas':
      return <Listas />;
    case 'lista':
      return <UnaLista key={id} id={id} />;
    case 'editar':
      return <Editar key={id} id={id} />;
    case 'acordes':
      return <Acordes key={id} id={id} />;
    case 'ajustes':
      return <Ajustes />;
    case 'papelera':
      return <Papelera />;
    case 'todas':
      return <Todas />;
    case 'pegar':
      return <PegarAMano />;
    case 'tanda':
      return <Tanda />;
    case 'compartido':
      return <Compartido />;
    default:
      return <Inicio />;
  }
}

function App() {
  useTema();
  const [estado, setEstado] = useState<'cargando' | 'lista' | 'error'>('cargando');
  useEffect(() => {
    // Si fallan las listas, las canciones se abren igual
    const listas = iniciarListas().catch((e: unknown) => console.error('No se pudieron abrir las listas', e));
    Promise.all([iniciar(), listas]).then(
      () => {
        setEstado('lista');
        iniciarNube();
      },
      (e: unknown) => {
        console.error(e);
        setEstado('error');
      },
    );
  }, []);
  if (estado === 'cargando') return null;
  if (estado === 'error') {
    return (
      <main className="pagina centrada">
        <p>No pude abrir las canciones guardadas en este dispositivo.</p>
        <button className="boton principal" onClick={() => location.reload()}>
          Probar de nuevo
        </button>
      </main>
    );
  }
  return (
    <>
      <Pantalla />
      <Avisos />
    </>
  );
}

escucharInstalacion();
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
