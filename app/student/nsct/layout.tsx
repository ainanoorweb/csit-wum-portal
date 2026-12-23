import { NsctNav } from '@/components/nsct/NsctNav.tsx';

export default function NsctLayout({ children }: { children: React.ReactNode }) {
  return <><NsctNav />{children}</>;
}
