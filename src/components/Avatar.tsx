import Image from "next/image";

const SIZES = { 40: "size-10", 48: "size-12" };

type Props = { name: string; url: string | null; size: keyof typeof SIZES };

/** The name is always next to it, so screen readers skip it. */
export function Avatar({ name, url, size }: Props) {
  const shape = `${SIZES[size]} shrink-0 rounded-full bg-neutral-800`;
  if (url) return <Image unoptimized src={url} alt="" width={size} height={size} className={`${shape} object-cover`} />;
  const initial = [...name.replace(/^@/, "")][0]?.toUpperCase();
  return (
    <span aria-hidden="true" className={`${shape} flex items-center justify-center text-lg font-semibold`}>
      {initial}
    </span>
  );
}
