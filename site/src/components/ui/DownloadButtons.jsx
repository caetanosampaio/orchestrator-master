import React, { useEffect, useRef, useState } from 'react';
import Button from './Button.jsx';
import { Icon } from './Icon.jsx';
import { DOWNLOADS, DOWNLOAD_PENDING } from '../../data.js';

// Sem link público, o clique leva a #baixar: o aviso precisa aparecer LÁ (para onde a página rola), não só no botão clicado.
// Por isso o clique dispara um evento e só a instância de dentro de #baixar mostra (e anuncia) o aviso.
const EVT = 'forge:download-pending';
/** Avisa que o instalador ainda não foi publicado (usado também pelo botão Baixar do menu). */
export const announceDownloadPending = () => { if (!DOWNLOADS.win && !DOWNLOADS.mac) window.dispatchEvent(new Event(EVT)); };

/**
 * Baixar para Windows / macOS. Sem link público (DOWNLOADS vazio), leva a #baixar e mostra o aviso, em vez de fingir um download.
 * `align`: 'center' | 'start'. `size`: tamanho dos botões. `ghost`: aparência do segundo botão.
 */
export default function DownloadButtons({ align = 'start', size = 'lg', ghost = 'ghost' }) {
  const [note, setNote] = useState('');
  const root = useRef(null);
  useEffect(() => {
    if (!root.current?.closest('#baixar')) return undefined;
    const on = () => setNote(DOWNLOAD_PENDING);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const item = (os, label, variant) => {
    const url = DOWNLOADS[os];
    return (
      <Button variant={variant} size={size} href={url || '#baixar'} onClick={url ? undefined : announceDownloadPending}>
        <Icon name="download" className="size-[18px]" />{label}
      </Button>
    );
  };
  return (
    <div ref={root} className={`flex flex-col gap-3 ${align === 'center' ? 'items-center' : 'items-start'}`}>
      <div className={`flex flex-wrap gap-3 ${align === 'center' ? 'justify-center' : ''}`}>
        {item('win', 'Baixar para Windows', 'molten')}
        {DOWNLOADS.mac ? item('mac', 'Baixar para macOS', ghost) : <Button variant={ghost} size={size} disabled>macOS em breve</Button>}
      </div>
      <p role="status" className={note ? `max-w-[52ch] rounded-lg border border-st-wait/35 bg-st-wait/[.07] px-4 py-2 text-[14px] text-fg ${align === 'center' ? 'text-center' : ''}` : 'sr-only'}>{note}</p>
    </div>
  );
}
