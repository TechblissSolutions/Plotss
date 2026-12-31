'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';

export function ListingPhoto({ src, alt = '', sizes, className = '', eager = false, compactFallback = false }: {
  src?: string; alt?: string; sizes: string; className?: string; eager?: boolean; compactFallback?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  if (compactFallback && (!src || failed === src)) return null;
  return <div className={`relative isolate overflow-hidden bg-sand ${className}`}>
    {src && failed !== src ? <Image src={src} alt={alt} fill sizes={sizes} className="object-cover"
      loading={eager ? 'eager' : 'lazy'} unoptimized={!src.startsWith('/')} onError={() => setFailed(src)} />
      : <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center text-sm text-stone">
        <ImageOff size={22} aria-hidden="true" /> No listing photo
      </div>}
  </div>;
}
