import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodePreview({ token }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!token) {
      setDataUrl('');
      return undefined;
    }

    QRCode.toDataURL(token, { width: 180, margin: 1 })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [token]);

  if (!token) return null;

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4">
      {dataUrl ? (
        <img src={dataUrl} alt="Event check-in QR pass" className="h-44 w-44 rounded-lg" />
      ) : (
        <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">
          Generating QR...
        </div>
      )}
      <p className="mt-2 font-mono text-[11px] break-all text-slate-600">{token}</p>
    </div>
  );
}
