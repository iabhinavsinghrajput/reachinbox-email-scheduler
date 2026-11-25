import { useState } from "react";

// public/onb-logo.png ho to wahi dikhata hai, warna pixel-font wala text logo
export default function Logo({ className = "h-7" }: { className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <span className="font-pixel text-3xl font-bold leading-none tracking-wider">ONB</span>;
  }
  return <img src="/onb-logo.png" alt="ONB" className={`${className} w-auto`} onError={() => setFailed(true)} />;
}
