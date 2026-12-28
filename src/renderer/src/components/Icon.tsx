const PATHS = {
  play: <path d="M5 3.5v9l7.5-4.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M5.5 3.5v9M10.5 3.5v9" strokeWidth="2.4" />,
  check: <path d="M3.5 8.5l3 3 6-7" />,
  chevron: <path d="M6 4l4 4-4 4" />,
  left: <path d="M10 4L6 8l4 4" />,
  plus: <path d="M8 3.5v9M3.5 8h9" />,
  close: <path d="M4 4l8 8M12 4l-8 8" />,
  edit: <path d="M3 13l.6-2.8L10.8 3 13 5.2 5.8 12.4z" />,
  up: <path d="M8 13V3.5M4 7l4-3.5L12 7" />,
  down: <path d="M8 3v9.5M4 9l4 3.5L12 9" />,
  link: (
    <path d="M6.5 9.5l3-3M7.5 4.5l1-1a2.8 2.8 0 014 4l-1 1M8.5 11.5l-1 1a2.8 2.8 0 01-4-4l1-1" />
  ),
  note: <path d="M3.5 2.5h9v11h-9zM6 6h4M6 9h4" />,
  parallel: <path d="M3 5.5h10M3 10.5h10" />,
  settings: (
    <path d="M2.5 5h5M11.5 5h2M2.5 11h2M8.5 11h5M9.5 3.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6zM6.5 9.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z" />
  ),
  warning: <path d="M8 2.5l6 10.5H2zM8 6.5v3M8 11.2v.1" />
}

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  )
}
