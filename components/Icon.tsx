// Small hand-drawn-feeling icons: round caps, slightly uneven lines.

const paths: Record<string, React.ReactNode> = {
  bell: (
    <>
      <path d="M6.2 16.6c.9-1 1.3-2.2 1.3-4.1V10a4.6 4.6 0 0 1 9.1-.2l.1 2.7c0 1.9.5 3.1 1.4 4.1-3.8.5-8.2.6-11.9 0Z" />
      <path d="M10.2 19.3c.5.8 1.1 1.1 1.9 1.1.8 0 1.4-.4 1.8-1.1" />
      <path d="M12 3.6v1.6" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.2v2.2M12 18.6v2.2M3.3 12h2.2M18.5 12h2.2M5.8 5.8l1.6 1.5M16.6 16.7l1.6 1.5M5.9 18.2l1.5-1.6M16.6 7.4l1.6-1.6" />
    </>
  ),
  plus: <path d="M12 5.2c.1 4.6 0 9.1-.1 13.6M5.3 12.1c4.4-.2 8.9-.2 13.4 0" />,
  x: <path d="M6.4 6.2c3.8 3.9 7.6 7.7 11.3 11.6M17.6 6.3c-3.9 3.7-7.6 7.6-11.2 11.5" />,
  check: <path d="M5 12.6c1.5 1.3 2.8 2.7 4 4.2 2.9-4.1 6-7.9 9.8-11.2" />,
  link: (
    <>
      <path d="M10.4 13.6a3.6 3.6 0 0 0 5.2.2l2.6-2.6a3.6 3.6 0 0 0-5.1-5.1l-1.2 1.1" />
      <path d="M13.6 10.4a3.6 3.6 0 0 0-5.2-.2l-2.6 2.6a3.6 3.6 0 0 0 5.1 5.1l1.2-1.1" />
    </>
  ),
  external: (
    <>
      <path d="M13.8 5.4h4.8v4.7M18.4 5.6l-7 7" />
      <path d="M16.6 13.6v4.1c0 .6-.4 1-1 1H6.4c-.6 0-1-.4-1-1V8.4c0-.6.4-1 1-1h4.1" />
    </>
  ),
  copy: (
    <>
      <rect x="8.6" y="8.4" width="10.2" height="10.4" rx="2.2" />
      <path d="M15.4 8.2V6.4c0-.8-.6-1.3-1.3-1.3H6.5c-.8 0-1.4.6-1.4 1.4v7.6c0 .8.6 1.3 1.3 1.3h2" />
    </>
  ),
  mail: (
    <>
      <rect x="3.8" y="6" width="16.4" height="12.2" rx="2.2" />
      <path d="M4.5 7.2c2.4 2 4.8 3.8 7.5 5.4 2.6-1.6 5-3.4 7.4-5.4" />
    </>
  ),
  trash: (
    <>
      <path d="M5 7.2h14M9.6 7V5.4c0-.6.4-1 1-1h2.9c.6 0 1 .4 1 1V7" />
      <path d="M6.6 7.4l.8 11.1c.1.7.6 1.2 1.3 1.2h6.6c.7 0 1.2-.5 1.3-1.2l.8-11.1" />
    </>
  ),
  edit: (
    <>
      <path d="M14.6 5.6l3.8 3.8-9.6 9.5-4.4.7.7-4.4 9.5-9.6Z" />
      <path d="M12.8 7.4l3.8 3.8" />
    </>
  ),
  image: (
    <>
      <rect x="3.8" y="5" width="16.4" height="14" rx="2.6" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4.4 16.6l4.4-3.7c.4-.3.9-.3 1.3 0l2.4 2 3-3c.4-.4 1-.4 1.4 0l3 2.9" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="9" width="16" height="11" rx="1.8" />
      <path d="M3.4 9.1h17.2M12 9v11" />
      <path d="M12 8.8c-1-2.6-3.8-4.4-5-3-1 1.3.7 3 5 3Zm0 0c1-2.6 3.8-4.4 5-3 1 1.3-.7 3-5 3Z" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.6" r="3.2" />
      <path d="M3.6 19c.6-3.2 2.8-5 5.4-5s4.9 1.8 5.4 5" />
      <path d="M15.4 5.8a3 3 0 0 1 .5 5.8M17 14.4c1.8.5 3 2.1 3.4 4.4" />
    </>
  ),
  shuffle: (
    <>
      <path d="M4 7.4h3.2c2.6 0 3.6 1.6 4.8 4.6s2.2 4.6 4.8 4.6H20" />
      <path d="M4 16.6h3.2c1.3 0 2.2-.4 2.9-1.2M13.9 8.6c.7-.8 1.6-1.2 2.9-1.2H20" />
      <path d="M17.6 5l2.4 2.4-2.4 2.4M17.6 14.2l2.4 2.4-2.4 2.4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.8 12.1C5 8 8.2 6 12 6s7 2 9.2 6.1C19 16 15.8 18 12 18s-7-2-9.2-5.9Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M2.8 12.1C5 8 8.2 6 12 6s7 2 9.2 6.1C19 16 15.8 18 12 18s-7-2-9.2-5.9Z" />
      <path d="M4.6 4.4c5 5 9.8 10 14.9 15.2" />
    </>
  ),
  qr: (
    <>
      <path d="M5 5.1h4.6v4.6H5.1ZM14.4 5h4.6v4.7h-4.6ZM5.1 14.3h4.6v4.7H5Z" />
      <path d="M14.4 14.4v1.8M17.4 14.3l1.6.1M14.5 18.9h1.7M18.9 17.4v1.6M16.8 16.8h.2" />
    </>
  ),
  dots: (
    <>
      <circle cx="5.6" cy="12.2" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="12" cy="11.9" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="18.4" cy="12.1" r="1.5" fill="currentColor" stroke="none" />
    </>
  ),
  arrow: <path d="M4.8 12.2c4.6-.2 9.2-.2 13.8 0M13.6 7.2c1.7 1.7 3.3 3.3 5 5-1.6 1.6-3.2 3.2-4.9 4.9" />,
  back: <path d="M19.2 12.2c-4.6-.2-9.2-.2-13.8 0M10.4 7.2c-1.7 1.7-3.3 3.3-5 5 1.6 1.6 3.2 3.2 4.9 4.9" />,
  caret: <path d="M7 10c1.7 1.6 3.4 3.3 5 5 1.7-1.7 3.4-3.4 5-5" />,
  chat: (
    <path d="M5.2 16.8C3.9 15.5 3.4 14 3.4 12.3c0-4 3.8-7 8.6-7s8.6 3 8.6 7-3.8 7-8.6 7c-1.4 0-2.7-.2-3.9-.7L4.6 19.8l.6-3Z" />
  ),
  calendar: (
    <>
      <rect x="4" y="5.6" width="16" height="14.4" rx="2.4" />
      <path d="M4.4 10h15.2M8.4 3.8v3.4M15.6 3.8v3.4" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.4" r="3.6" />
      <path d="M5 19.6c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6" />
    </>
  ),
  home: (
    <>
      <path d="M4.2 11.2 12 4.6l7.8 6.7" />
      <path d="M6.2 9.8v9.4c3.9.2 7.7.2 11.6 0V9.7" />
      <path d="M10 19.3v-4.6c1.4-.2 2.7-.2 4 0v4.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12.6" r="7.6" />
      <path d="M12 8.6v4.2l2.7 1.8M9.8 2.9h4.4" />
    </>
  ),
  // A gift whose ribbon is a "+" floating inside the box: the dock's "add a wish".
  giftAdd: (
    <>
      <rect x="3.6" y="6.6" width="16.8" height="3.6" rx="1.2" />
      <path d="M5.2 10.4v9.4c0 .7.5 1.2 1.2 1.2h11.2c.7 0 1.2-.5 1.2-1.2v-9.4" />
      <path d="M12 6.4c-1-2.4-3.6-3.9-4.7-2.6-.9 1.2.6 2.6 4.7 2.6Zm0 0c1-2.4 3.6-3.9 4.7-2.6.9 1.2-.6 2.6-4.7 2.6Z" />
      <path d="M12 13.4v4.6M9.7 15.7h4.6" />
    </>
  ),
  partyHat: (
    <>
      <path d="M12 6.2 5.2 19.4c4.5 1.1 9.1 1.1 13.6 0L12 6.2Z" />
      <circle cx="12" cy="4.2" r="1.7" />
      <path d="M9.3 11.9c1.8.6 3.7.5 5.5-.2M7.3 15.9c3.1.8 6.3.7 9.4-.2" />
    </>
  ),
  refresh: (
    <>
      <path d="M19 12a7 7 0 1 1-2.1-5" />
      <path d="M17.4 3.8l-.3 3.6-3.6-.2" />
    </>
  ),
};

export function Icon({ name, size = 20, className }: { name: keyof typeof paths | string; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ flex: "none" }}
    >
      {paths[name]}
    </svg>
  );
}
