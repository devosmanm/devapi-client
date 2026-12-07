import type { ReactNode } from 'react';

// Small line icons for the main navigation, drawn here so no icon library is needed. They are
// decoration: the words next to them (or the link's own accessible name) say what they mean.

function Icon({ children, className = 'size-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

type IconProps = { className?: string };

/** The look of the round + button that opens the New menu (in the sidebar and in the folded strip). */
export const NEW_BUTTON_CLASS =
  'inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-brand-600 text-brand-600 transition-colors hover:bg-brand-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

/**
 * The sidebar button: a rounded frame with a divider on the left, like the panel toggle of a chat
 * app. While the sidebar is open, the strip left of the divider (where the sidebar is) is filled in
 * the brand colour.
 */
export const SidebarIcon = ({ className, open = false }: IconProps & { open?: boolean }) => (
  <Icon {...(className ? { className } : {})}>
    {open && (
      <path
        d="M9.5 4.5h-3A3.5 3.5 0 0 0 3 8v8a3.5 3.5 0 0 0 3.5 3.5h3Z"
        stroke="none"
        className="fill-brand-600"
      />
    )}
    <rect x="3" y="4.5" width="18" height="15" rx="3.5" />
    <path d="M9.5 4.5v15" />
  </Icon>
);

/** A circled "i": more information about this item. */
export const InfoIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 8h.01" />
  </Icon>
);

export const HelpIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.9c-.7.3-1 .8-1 1.6M12 17h.01" />
  </Icon>
);

export const CloseIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);

export const PlusIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const DashboardIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
  </Icon>
);

export const EnvironmentsIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <path d="m12 3.5-8.5 4.75L12 13l8.5-4.75L12 3.5Z" />
    <path d="m3.5 12.25 8.5 4.75 8.5-4.75" />
    <path d="m3.5 16.25 8.5 4.75 8.5-4.75" />
  </Icon>
);

export const HistoryIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

export const SettingsIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
    <circle cx="16" cy="7" r="2.25" />
    <circle cx="8" cy="17" r="2.25" />
  </Icon>
);

export const SunIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
  </Icon>
);

export const MoonIcon = ({ className }: IconProps) => (
  <Icon {...(className ? { className } : {})}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </Icon>
);
