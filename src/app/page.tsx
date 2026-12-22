'use client';
import dynamic from 'next/dynamic';

const VillageApp = dynamic(() => import('../ui/VillageApp'), { ssr: false });

export default function Page() {
  return <VillageApp />;
}
