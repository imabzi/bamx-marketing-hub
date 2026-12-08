'use client';

import { Download } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import styles from './publications.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Stable public URL of the publication record (never a file URL). */
  url: string;
  name: string;
}

function download(href: string, fileName: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  link.click();
}

export function QrDialog({ open, onClose, url, name }: Props) {
  const [png, setPng] = useState<string | null>(null);
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const options = { margin: 2, errorCorrectionLevel: 'M' as const, color: { dark: '#161615', light: '#ffffff' } };
    Promise.all([QRCode.toDataURL(url, { ...options, width: 1200 }), QRCode.toString(url, { ...options, type: 'svg' })]).then(([dataUrl, svgText]) => {
      if (cancelled) return;
      setPng(dataUrl);
      setSvg(svgText);
    });
    return () => {
      cancelled = true;
    };
  }, [open, url]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="QR code"
      description="Points to the stable public link — it keeps working when the PDF is replaced."
      footer={
        <>
          <Button icon={<Download />} disabled={!svg} onClick={() => svg && download(URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), `${name}-qr.svg`)}>
            SVG
          </Button>
          <Button variant="primary" icon={<Download />} disabled={!png} onClick={() => png && download(png, `${name}-qr.png`)}>
            PNG
          </Button>
        </>
      }
    >
      <div className={styles.qr}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {png ? <img src={png} alt={`QR code for ${url}`} /> : <div className={styles.qrPlaceholder} />}
        <code className={styles.qrUrl}>{url}</code>
      </div>
    </Dialog>
  );
}
